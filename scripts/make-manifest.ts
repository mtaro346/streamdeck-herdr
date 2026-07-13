#!/usr/bin/env tsx
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { COMMANDS, type Command } from "../src/commands.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SD_PLUGIN = "com.asuka.herdr.sdPlugin";
const PLUGIN_UUID = "com.asuka.herdr";
const OUT = path.join(ROOT, SD_PLUGIN, "manifest.json");

interface ActionState {
	readonly Image: string;
	readonly Title: string;
	readonly TitleAlignment: "top" | "middle" | "bottom";
	readonly TitleColor: string;
	readonly FontSize: number;
	readonly FontStyle: "Regular" | "Bold" | "Italic" | "Bold Italic";
	readonly ShowTitle: boolean;
}

interface Action {
	readonly Name: string;
	readonly UUID: string;
	readonly Icon: string;
	readonly Tooltip: string;
	readonly Controllers: readonly ["Keypad"];
	readonly States: readonly [ActionState];
	readonly DisableAutomaticStates: true;
}

function combinedTooltip(command: Command): string {
	if (!command.long) return command.primary.tooltip;
	return `${command.primary.tooltip} ${command.long.tooltip}`;
}

function buildAction(command: Command): Action {
	const id = command.id;
	return {
		Name: command.primary.label,
		UUID: `${PLUGIN_UUID}.${id}`,
		Icon: `imgs/actions/${id}/icon`,
		Tooltip: combinedTooltip(command),
		Controllers: ["Keypad"],
		States: [
			{
				Image: `imgs/actions/${id}/key`,
				Title: command.primary.label,
				TitleAlignment: "bottom",
				TitleColor: "#FFFFFF",
				FontSize: 9,
				FontStyle: "Bold",
				ShowTitle: true,
			},
		],
		DisableAutomaticStates: true,
	};
}

const manifest = {
	Name: "herdr",
	Version: "0.1.0.0",
	Author: "asuka",
	Actions: COMMANDS.map(buildAction),
	Category: "herdr",
	CategoryIcon: "imgs/plugin/category-icon",
	CodePath: "bin/plugin.js",
	Description:
		"Trigger herdr terminal-multiplexer actions (pane splits, close, swap, launch/detach) from Stream Deck. Long-press the Swap and Herdr buttons for a secondary action.",
	Icon: "imgs/plugin/marketplace",
	SDKVersion: 2,
	Software: { MinimumVersion: "6.5" },
	OS: [{ Platform: "mac", MinimumVersion: "12" }],
	Nodejs: { Version: "20", Debug: "enabled" },
	UUID: PLUGIN_UUID,
} as const;

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`wrote ${OUT} (${manifest.Actions.length} actions)`);
