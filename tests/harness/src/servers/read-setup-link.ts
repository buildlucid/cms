import { readFile } from "node:fs/promises";
import { stripVTControlCharacters } from "node:util";

const TIMEOUT_MS = 30_000;
const INTERVAL_MS = 100;
const SETUP_LINK = /https?:\/\/\S+\/admin\/setup\?token=[a-f0-9]+/g;

/**
 * Waits for the setup link a served server prints while no account exists, and returns the newest
 * one in its log. Node servers print it once they listen and `lucidcms preview` in its banner, so
 * it can arrive a moment after the server first answers.
 */
const readSetupLink = async (log: string): Promise<string> => {
	const deadline = Date.now() + TIMEOUT_MS;
	while (Date.now() < deadline) {
		const output = await readFile(log, "utf8").catch(() => "");
		const link = stripVTControlCharacters(output).match(SETUP_LINK)?.at(-1);
		if (link) {
			return link;
		}

		await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
	}

	throw new Error(
		`The server printed no setup link within ${TIMEOUT_MS / 1000}s. See ${log}`,
	);
};

export default readSetupLink;
