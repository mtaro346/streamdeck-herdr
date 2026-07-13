import { spawn } from "node:child_process";
import streamDeck from "@elgato/streamdeck";
import { Key, keyboard } from "@nut-tree-fork/nut-js";

import type { KeyStep, Modifier, SendAction } from "./commands.js";

/**
 * macOS process names of apps where herdr typically runs. We only inject
 * keystrokes when one of these is frontmost — protects against `Ctrl+B, X`
 * closing a pane in Slack while you're chatting.
 *
 * Compared case-insensitively: System Events reports some bundles' process
 * name in lowercase regardless of their display name (e.g. Ghostty.app's
 * frontmost process is literally "ghostty", not "Ghostty").
 */
const TARGET_APPS: ReadonlySet<string> = new Set(
	[
		"Ghostty",
		"iTerm2",
		"Terminal",
		"WezTerm",
		"Warp",
		"Code", // VS Code
		"Cursor",
		"Windsurf",
		"Zed",
		"Alacritty",
		"kitty",
		"cmux",
	].map((name) => name.toLowerCase()),
);

/**
 * Tighten nut-js's default 100ms inter-action delay. We still want some pacing
 * (the receiving TUI processes events from a pty buffer with finite throughput)
 * but 100ms makes a two-step prefix chord feel laggy.
 */
keyboard.config.autoDelayMs = 5;

const MODIFIER_TO_KEY: Readonly<Record<Modifier, Key>> = {
	control: Key.LeftControl,
	option: Key.LeftAlt,
};

const CHAR_TO_KEY: Readonly<Record<string, Key>> = {
	a: Key.A, b: Key.B, c: Key.C, d: Key.D, e: Key.E, f: Key.F, g: Key.G,
	h: Key.H, i: Key.I, j: Key.J, k: Key.K, l: Key.L, m: Key.M, n: Key.N,
	o: Key.O, p: Key.P, q: Key.Q, r: Key.R, s: Key.S, t: Key.T, u: Key.U,
	v: Key.V, w: Key.W, x: Key.X, y: Key.Y, z: Key.Z,
	"-": Key.Minus,
};

function stepToKeys(step: Exclude<KeyStep, { type: "wait" }>): readonly Key[] {
	const mods = (step.mods ?? []).map((m) => MODIFIER_TO_KEY[m]);
	const main = CHAR_TO_KEY[step.char.toLowerCase()];
	if (main === undefined) throw new Error(`unmapped char: ${step.char}`);
	return [...mods, main];
}

async function sendKeys(sequence: readonly KeyStep[]): Promise<void> {
	for (const step of sequence) {
		if (step.type === "wait") {
			await new Promise((resolve) => setTimeout(resolve, step.ms));
			continue;
		}
		const keys = stepToKeys(step);
		await keyboard.pressKey(...keys);
		// Release in reverse so modifiers don't get released before the main key.
		await keyboard.releaseKey(...[...keys].reverse());
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Ghostty occasionally processed the first character of a burst-typed string
 * twice ("hherdr"). Rapid synthetic CGEvents are known to get double-delivered
 * by some apps; a lead-in pause plus per-character pacing eliminates that.
 */
const TYPE_LEAD_IN_MS = 60;
const TYPE_CHAR_GAP_MS = 30;

/**
 * Type plain text and (optionally) press Enter.
 *
 * `keyboard.type` on macOS uses CGEvents with a unicode string payload, which
 * bypasses the keyboard layout and active IME entirely — the receiving app
 * sees the text as if pasted, regardless of whether the IME is in kana/romaji
 * mode. No clipboard hijacking, no 英数/かな bracket dance, no osascript subprocess.
 */
async function sendText(text: string, submit: boolean): Promise<void> {
	await sleep(TYPE_LEAD_IN_MS);
	for (const char of text) {
		await keyboard.type(char);
		await sleep(TYPE_CHAR_GAP_MS);
	}
	if (submit) {
		await sleep(100);
		await keyboard.pressKey(Key.Enter);
		await keyboard.releaseKey(Key.Enter);
	}
}

/** Run a one-line AppleScript. Used only to query the frontmost app. */
async function runOsascript(script: string): Promise<string> {
	return new Promise((resolve, reject) => {
		const proc = spawn("osascript", ["-e", script]);
		let stdout = "";
		let stderr = "";
		proc.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString("utf8");
		});
		proc.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString("utf8");
		});
		proc.on("error", reject);
		proc.on("close", (code) => {
			if (code === 0) {
				resolve(stdout);
			} else {
				reject(new Error(`osascript exited ${code}: ${stderr.trim()}`));
			}
		});
	});
}

async function frontmostApp(): Promise<string> {
	const out = await runOsascript(
		`tell application "System Events" to get name of first application process whose frontmost is true`,
	);
	return out.trim();
}

async function doSend(action: SendAction): Promise<void> {
	let front: string;
	try {
		front = await frontmostApp();
	} catch (error: unknown) {
		streamDeck.logger.error("failed to query frontmost app", error);
		return;
	}

	if (!TARGET_APPS.has(front)) {
		streamDeck.logger.info(`skip — frontmost is "${front}", not a known terminal`);
		return;
	}

	try {
		if (action.kind === "text") {
			await sendText(action.text, action.submit ?? true);
		} else {
			await sendKeys(action.sequence);
		}
		streamDeck.logger.debug(`sent ${action.kind} to ${front}`);
	} catch (error: unknown) {
		streamDeck.logger.error("failed to send keystroke", error);
	}
}

/**
 * Serialized queue: rapid presses queue up and execute in order. Without this,
 * mashing buttons could interleave key events at the receiving TUI.
 */
let pending: Promise<void> = Promise.resolve();

/**
 * Inject a herdr action into the frontmost terminal application.
 *
 * No-op when the frontmost app is not a recognized terminal — protects against
 * sending prefix chords or typing "herdr" into Slack, the browser, etc.
 */
export function sendToTerminal(action: SendAction): Promise<void> {
	const next = pending.catch(() => undefined).then(() => doSend(action));
	pending = next;
	return next;
}
