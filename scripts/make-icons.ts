#!/usr/bin/env tsx
/**
 * Renders build-time SVG icons to PNG via resvg.
 *
 * Visual language follows herdr's brand (herdr.dev): dark navy, periwinkle,
 * and the agent status colors (green idle / amber working / crimson blocked).
 *
 * Key icons are rounded cards with a small transparent outer margin. Buttons
 * that carry a long-press action get ONE unified composition — no separate
 * corner badge: the focused pane (green dot, top-left) acts from a single
 * origin, the tap target sits to its right in periwinkle, the hold target
 * below it in amber. The launch key embeds the official herdr logo verbatim.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Resvg } from "@resvg/resvg-js";

import { COMMANDS, type Command, type Glyph } from "../src/commands.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN_ROOT = path.join(ROOT, "com.asuka.herdr.sdPlugin");
const OUT_PLUGIN = path.join(PLUGIN_ROOT, "imgs/plugin");
const OUT_ACTIONS = path.join(PLUGIN_ROOT, "imgs/actions");
const LOGO_SRC = path.join(ROOT, "assets/herdr-logo.png");

// herdr brand palette (sampled from herdr.dev logo / OG card).
const COLOR_BG = "#15151d";
const COLOR_PERI = "#b9befa";
const COLOR_PERI_DIM = "#565b83";
const COLOR_AMBER = "#e8960c";
const COLOR_GREEN = "#3fae4e";
const COLOR_CRIMSON = "#e5163f";
const COLOR_MONO = "#ffffff";

/** Rounded-card framing shared by every key icon. */
const CARD_MARGIN_RATIO = 0.05;
const CARD_RADIUS_RATIO = 0.13;

interface Rect {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}

function roundedRect(r: Rect, stroke: string, strokeW: number, radius: number, dash?: string): string {
	const dashAttr = dash ? ` stroke-dasharray="${dash}"` : "";
	return `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" rx="${radius}" ry="${radius}"${dashAttr}/>`;
}

function dot(cx: number, cy: number, r: number, fill: string): string {
	return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
}

function plusMark(cx: number, cy: number, arm: number, stroke: string, strokeW: number): string {
	return `<path d="M ${cx - arm} ${cy} L ${cx + arm} ${cy} M ${cx} ${cy - arm} L ${cx} ${cy + arm}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round"/>`;
}

function crossMark(cx: number, cy: number, arm: number, stroke: string, strokeW: number): string {
	return `<path d="M ${cx - arm} ${cy - arm} L ${cx + arm} ${cy + arm} M ${cx + arm} ${cy - arm} L ${cx - arm} ${cy + arm}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round"/>`;
}

function doubleArrow(cx: number, cy: number, halfLen: number, vertical: boolean, stroke: string, strokeW: number): string {
	const head = strokeW * 1.6;
	if (!vertical) {
		const x1 = cx - halfLen, x2 = cx + halfLen;
		return (
			`<path d="M ${x1} ${cy} L ${x2} ${cy}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round"/>` +
			`<path d="M ${x1 + head} ${cy - head} L ${x1} ${cy} L ${x1 + head} ${cy + head}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/>` +
			`<path d="M ${x2 - head} ${cy - head} L ${x2} ${cy} L ${x2 - head} ${cy + head}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/>`
		);
	}
	const y1 = cy - halfLen, y2 = cy + halfLen;
	return (
		`<path d="M ${cx} ${y1} L ${cx} ${y2}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round"/>` +
		`<path d="M ${cx - head} ${y1 + head} L ${cx} ${y1} L ${cx + head} ${y1 + head}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/>` +
		`<path d="M ${cx - head} ${y2 - head} L ${cx} ${y2} L ${cx + head} ${y2 - head}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/>`
	);
}

// ─── Unified key compositions ───────────────────────────────────
//
// Shared layout for split/swap: the focused pane occupies the top-left,
// the tap target the top-right slot (periwinkle), the hold target the
// bottom-left slot (amber). The bottom-right corner stays empty for the
// key title.

interface UnifiedLayout {
	readonly focus: Rect;
	readonly right: Rect;
	readonly below: Rect;
	readonly strokeW: number;
	readonly radius: number;
	readonly dotR: number;
	readonly dash: string;
}

function unifiedLayout(box: Rect): UnifiedLayout {
	const u = box.w;
	const pane = (x: number, y: number, w: number, h: number): Rect => ({
		x: box.x + x * u,
		y: box.y + y * u,
		w: w * u,
		h: h * u,
	});
	return {
		focus: pane(0, 0, 0.56, 0.56),
		right: pane(0.68, 0, 0.32, 0.56),
		below: pane(0, 0.68, 0.56, 0.32),
		strokeW: u * 0.05,
		radius: u * 0.07,
		dotR: u * 0.055,
		dash: `${u * 0.055} ${u * 0.04}`,
	};
}

function focusPane(l: UnifiedLayout): string {
	const c = { cx: l.focus.x + l.focus.w / 2, cy: l.focus.y + l.focus.h / 2 };
	return roundedRect(l.focus, COLOR_PERI, l.strokeW, l.radius) + dot(c.cx, c.cy, l.dotR, COLOR_GREEN);
}

/** Split: dashed ghost panes with `+` — tap creates right, hold creates below. */
function drawSplitKey(box: Rect): string {
	const l = unifiedLayout(box);
	const rightC = { cx: l.right.x + l.right.w / 2, cy: l.right.y + l.right.h / 2 };
	const belowC = { cx: l.below.x + l.below.w / 2, cy: l.below.y + l.below.h / 2 };
	return (
		focusPane(l) +
		roundedRect(l.right, COLOR_PERI, l.strokeW * 0.85, l.radius, l.dash) +
		plusMark(rightC.cx, rightC.cy, box.w * 0.06, COLOR_PERI, l.strokeW) +
		roundedRect(l.below, COLOR_AMBER, l.strokeW * 0.85, l.radius, l.dash) +
		plusMark(belowC.cx, belowC.cy, box.w * 0.06, COLOR_AMBER, l.strokeW)
	);
}

/** Swap: exchange arrows — tap swaps with the right pane, hold with the one below. */
function drawSwapKey(box: Rect): string {
	const l = unifiedLayout(box);
	const arrowW = l.strokeW * 0.95;
	const hArrow = doubleArrow(box.x + box.w * 0.62, l.focus.y + l.focus.h * 0.5, box.w * 0.19, false, COLOR_PERI, arrowW);
	const vArrow = doubleArrow(l.focus.x + l.focus.w * 0.5, box.y + box.w * 0.62, box.w * 0.19, true, COLOR_AMBER, arrowW);
	return (
		focusPane(l) +
		roundedRect(l.right, COLOR_PERI, l.strokeW * 0.85, l.radius) +
		roundedRect(l.below, COLOR_AMBER, l.strokeW * 0.85, l.radius) +
		hArrow +
		vArrow
	);
}

/** Close: the doomed pane in crimson with an ×, its healthy neighbor dimmed. */
function drawCloseKey(box: Rect): string {
	const gap = box.w * 0.09;
	const w = (box.w - gap) / 2;
	const strokeW = box.w * 0.05;
	const radius = box.w * 0.07;
	const keep: Rect = { x: box.x, y: box.y, w, h: box.h };
	const doomed: Rect = { x: box.x + w + gap, y: box.y, w, h: box.h };
	return (
		roundedRect(keep, COLOR_PERI_DIM, strokeW, radius) +
		dot(keep.x + keep.w / 2, keep.y + keep.h / 2, box.w * 0.055, COLOR_GREEN) +
		roundedRect(doomed, COLOR_CRIMSON, strokeW, radius) +
		crossMark(doomed.x + doomed.w / 2, doomed.y + doomed.h / 2, doomed.w * 0.2, COLOR_CRIMSON, strokeW * 1.2)
	);
}

// ─── Small mono icons (Stream Deck action list) ─────────────────

function drawMono(glyph: Glyph, box: Rect): string {
	const strokeW = box.w * 0.06;
	const radius = box.w * 0.08;
	const gap = box.w * 0.1;
	const w = (box.w - gap) / 2;
	const left: Rect = { x: box.x, y: box.y, w, h: box.h };
	const right: Rect = { x: box.x + w + gap, y: box.y, w, h: box.h };
	switch (glyph) {
		case "split":
			return roundedRect(left, COLOR_MONO, strokeW, radius) + roundedRect(right, COLOR_MONO, strokeW, radius, `${box.w * 0.06} ${box.w * 0.05}`);
		case "close-pane":
			return (
				roundedRect(left, COLOR_MONO, strokeW, radius) +
				roundedRect(right, COLOR_MONO, strokeW, radius) +
				crossMark(right.x + right.w / 2, right.y + right.h / 2, right.w * 0.22, COLOR_MONO, strokeW)
			);
		case "swap":
			return (
				roundedRect(left, COLOR_MONO, strokeW, radius) +
				roundedRect(right, COLOR_MONO, strokeW, radius) +
				doubleArrow(box.x + box.w / 2, box.y + box.h / 2, box.w * 0.24, false, COLOR_MONO, strokeW)
			);
		case "launch":
			return drawPrompt(box, COLOR_MONO);
	}
}

/** `>-` prompt — herdr's eye, used for the mono launch and category icons. */
function drawPrompt(box: Rect, color: string): string {
	const s = box.w / 100;
	return (
		`<g transform="translate(${box.x} ${box.y}) scale(${s})" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">` +
		`<path d="M 20 26 L 52 50 L 20 74"/><path d="M 62 74 L 84 74"/></g>`
	);
}

// ─── Rendering ──────────────────────────────────────────────────

function renderPng(svg: string, outPath: string, width: number): void {
	const resvg = new Resvg(svg, { fitTo: { mode: "width", value: width } });
	writeFileSync(outPath, resvg.render().asPng());
}

function svgOpen(size: number): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`;
}

/** Rounded dark card with transparent outer margin; content drawn inside. */
function keyCardSvg(size: number, content: string): string {
	const m = size * CARD_MARGIN_RATIO;
	const card = size - m * 2;
	const radius = card * CARD_RADIUS_RATIO;
	return (
		svgOpen(size) +
		`<rect x="${m}" y="${m}" width="${card}" height="${card}" fill="${COLOR_BG}" rx="${radius}" ry="${radius}"/>` +
		content +
		"</svg>"
	);
}

/**
 * Official herdr logo as a rounded card. The key rendition sits a step
 * smaller than the other keys' cards so the logo gets extra breathing room.
 */
function logoKeySvg(size: number, marginRatio: number = CARD_MARGIN_RATIO): string {
	const m = size * marginRatio;
	const card = size - m * 2;
	const radius = card * CARD_RADIUS_RATIO;
	const logoB64 = readFileSync(LOGO_SRC).toString("base64");
	return (
		svgOpen(size) +
		`<defs><clipPath id="card"><rect x="${m}" y="${m}" width="${card}" height="${card}" rx="${radius}" ry="${radius}"/></clipPath></defs>` +
		`<image x="${m}" y="${m}" width="${card}" height="${card}" clip-path="url(#card)" xlink:href="data:image/png;base64,${logoB64}"/>` +
		"</svg>"
	);
}

function monoSvg(size: number, glyph: Glyph): string {
	const inset = size * 0.12;
	const box: Rect = { x: inset, y: inset, w: size - inset * 2, h: size - inset * 2 };
	return svgOpen(size) + drawMono(glyph, box) + "</svg>";
}

function keySvg(command: Command, size: number): string {
	if (command.glyph === "launch") {
		return logoKeySvg(size, CARD_MARGIN_RATIO + 0.05);
	}
	// Content area sits inside the card with its own breathing room.
	const inset = size * 0.16;
	const box: Rect = { x: inset, y: inset, w: size - inset * 2, h: size - inset * 2 };
	const content =
		command.glyph === "split" ? drawSplitKey(box) : command.glyph === "swap" ? drawSwapKey(box) : drawCloseKey(box);
	return keyCardSvg(size, content);
}

function generateCommandIcons(command: Command): void {
	const dir = path.join(OUT_ACTIONS, command.id);
	mkdirSync(dir, { recursive: true });

	renderPng(monoSvg(40, command.glyph), path.join(dir, "icon.png"), 20);
	renderPng(monoSvg(40, command.glyph), path.join(dir, "icon@2x.png"), 40);
	renderPng(keySvg(command, 144), path.join(dir, "key.png"), 72);
	renderPng(keySvg(command, 144), path.join(dir, "key@2x.png"), 144);

	console.log(`wrote ${command.id} icons`);
}

mkdirSync(OUT_PLUGIN, { recursive: true });
mkdirSync(OUT_ACTIONS, { recursive: true });

for (const command of COMMANDS) {
	generateCommandIcons(command);
}

const promptSvg = (size: number) => {
	const inset = size * 0.12;
	return svgOpen(size) + drawPrompt({ x: inset, y: inset, w: size - inset * 2, h: size - inset * 2 }, COLOR_MONO) + "</svg>";
};
renderPng(promptSvg(56), path.join(OUT_PLUGIN, "category-icon.png"), 28);
renderPng(promptSvg(56), path.join(OUT_PLUGIN, "category-icon@2x.png"), 56);
renderPng(logoKeySvg(288), path.join(OUT_PLUGIN, "marketplace.png"), 144);
renderPng(logoKeySvg(288), path.join(OUT_PLUGIN, "marketplace@2x.png"), 288);

console.log("wrote plugin-level icons");
