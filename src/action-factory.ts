import {
	action,
	type KeyDownEvent,
	type KeyUpEvent,
	SingletonAction,
	streamDeck,
} from "@elgato/streamdeck";

import type { Command, CommandAction } from "./commands.js";
import { LONG_PRESS_MS } from "./commands.js";
import { sendToTerminal } from "./keystroke.js";

type EmptySettings = Record<string, never>;

export function actionUuid(command: Command): string {
	return `com.asuka.herdr.${command.id}`;
}

/**
 * Build a SingletonAction instance for a single command.
 *
 * Buttons with no `long` action fire on key-down, like a normal button.
 * Buttons with a `long` action start a timer on key-down: if the key is
 * released before it fires, the primary action runs; if it fires first,
 * the long-press action runs and the eventual key-up is a no-op (mirrors
 * rectangle's onKeyDown/onKeyUp timer pattern).
 */
export function buildActionInstance(command: Command): SingletonAction<EmptySettings> {
	@action({ UUID: actionUuid(command) })
	class GeneratedAction extends SingletonAction<EmptySettings> {
		private pending = new Map<string, ReturnType<typeof setTimeout>>();

		override async onKeyDown(ev: KeyDownEvent<EmptySettings>): Promise<void> {
			if (!command.long) {
				await this.run(command.primary);
				return;
			}

			const longAction = command.long;
			const timeoutId = setTimeout(() => {
				this.pending.delete(ev.action.id);
				void this.run(longAction);
			}, LONG_PRESS_MS);
			this.pending.set(ev.action.id, timeoutId);
		}

		override async onKeyUp(ev: KeyUpEvent<EmptySettings>): Promise<void> {
			const timeoutId = this.pending.get(ev.action.id);
			if (timeoutId === undefined) {
				// No `long` action (already fired on key-down), or the long-press
				// timer already fired and ran — nothing left to do.
				return;
			}
			clearTimeout(timeoutId);
			this.pending.delete(ev.action.id);
			await this.run(command.primary);
		}

		private async run(step: CommandAction): Promise<void> {
			streamDeck.logger.info(`pressed: ${command.id} — ${step.label}`);
			await sendToTerminal(step.send);
		}
	}
	return new GeneratedAction();
}
