import streamDeck from "@elgato/streamdeck";

import { buildActionInstance } from "./action-factory.js";
import { COMMANDS } from "./commands.js";

streamDeck.logger.setLevel("info");

for (const command of COMMANDS) {
	streamDeck.actions.registerAction(buildActionInstance(command));
}

streamDeck.logger.info(`registered ${COMMANDS.length} actions`);

streamDeck.connect();
