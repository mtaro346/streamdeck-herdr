/**
 * Single source of truth for every herdr action exposed by this plugin.
 *
 * Add or change a button by editing COMMANDS — manifest.json and icon PNGs
 * are generated from this list (see scripts/make-manifest.ts, scripts/make-icons.ts).
 *
 * Every action is sent as a single Ctrl+Alt+<key> chord, not herdr's default
 * two-step Ctrl+B-prefix sequence. The corresponding rebinding must exist in
 * ~/.config/herdr/config.toml's [keys] section (see README.md) — a two-step
 * prefix chord synthesized via keystroke injection has to survive herdr
 * re-entering "wait for next key" state between the two presses, which is an
 * extra failure point a single simultaneous chord doesn't have.
 */

export type Modifier = "control" | "option";

/** A single keyboard step. */
export type KeyStep =
	| { readonly type: "char"; readonly char: string; readonly mods?: readonly Modifier[] }
	| { readonly type: "wait"; readonly ms: number };

export type SendAction =
	| { readonly kind: "keys"; readonly sequence: readonly KeyStep[] }
	| { readonly kind: "text"; readonly text: string; readonly submit?: boolean };

/**
 * Which build-time icon to draw for a button. One glyph per button — for
 * buttons with a long-press action the tap and hold semantics are folded
 * into a single unified composition (tap = periwinkle, hold = amber).
 */
export type Glyph = "split" | "close-pane" | "swap" | "launch";

export interface CommandAction {
	/** Short label shown on the Stream Deck key. */
	readonly label: string;
	/** Hover tooltip in the Stream Deck app actions panel. */
	readonly tooltip: string;
	/** What to send when this action fires. */
	readonly send: SendAction;
}

export interface Command {
	/** Kebab-case ID. Becomes the action UUID suffix (e.g. "close-pane" → com.asuka.herdr.close-pane). */
	readonly id: string;
	/** Build-time icon for this button. */
	readonly glyph: Glyph;
	readonly primary: CommandAction;
	/** Fires on long-press instead of primary. Omit for single-action buttons. */
	readonly long?: CommandAction;
}

/** A single Ctrl+Alt+<char> chord — herdr's prefix-free binding shape. */
function chord(char: string): SendAction {
	return { kind: "keys", sequence: [{ type: "char", char, mods: ["control", "option"] }] };
}

export const LONG_PRESS_MS = 500;

export const COMMANDS: readonly Command[] = [
	{
		id: "split",
		glyph: "split",
		primary: {
			label: "Split",
			tooltip: "Tap: split side-by-side — new pane appears on the right (Ctrl+Alt+V).",
			send: chord("v"),
		},
		long: {
			label: "Split",
			tooltip: "Hold: split stacked — new pane appears below (Ctrl+Alt+H).",
			send: chord("h"),
		},
	},
	{
		id: "close-pane",
		glyph: "close-pane",
		primary: {
			label: "Close",
			tooltip: "Close the focused pane (Ctrl+Alt+X).",
			send: chord("x"),
		},
	},
	{
		id: "swap",
		glyph: "swap",
		primary: {
			label: "Swap",
			tooltip: "Tap: swap the focused pane with the pane to the right (Ctrl+Alt+L).",
			send: chord("l"),
		},
		long: {
			label: "Swap",
			tooltip: "Hold: swap the focused pane with the pane below (Ctrl+Alt+S).",
			send: chord("s"),
		},
	},
	{
		id: "launch-detach",
		glyph: "launch",
		primary: {
			label: "Herdr",
			tooltip: "Tap: launch herdr in the frontmost terminal.",
			send: { kind: "text", text: "herdr", submit: true },
		},
		long: {
			label: "Herdr",
			tooltip: "Hold: detach the current herdr session (Ctrl+Alt+Q).",
			send: chord("q"),
		},
	},
];
