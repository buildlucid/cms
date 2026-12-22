import { parseArgs } from "node:util";
import pc from "picocolors";
import check from "./commands/check.ts";
import publish from "./commands/publish.ts";
import version from "./commands/version.ts";
import { icons, printMessage } from "./utils/ui.ts";

const HELP = `
${pc.cyan("◆")} ${pc.bold("Lucid release")}

  ${pc.bold("npm run release:version")}                  Choose what to release
  ${pc.bold("npm run release:version minor")}            Every package. Also major, or a version like 0.22.0
  ${pc.bold("npm run release:version patch sharp s3")}   Only the packages you name
  ${pc.bold("npm run release:publish")}                  Publish to npm and GitHub
  ${pc.bold("npm run release:check")}                    Check versions and changelogs

  ${pc.dim("--dry-run")}   Show the plan and write the release notes, and change nothing else
  ${pc.dim("--yes")}       Skip release:version's question

  Steps for each kind of release: scripts/release/README.md
`;

const main = async () => {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			"dry-run": { type: "boolean", default: false },
			yes: { type: "boolean", short: "y", default: false },
			help: { type: "boolean", short: "h", default: false },
		},
	});
	const [command, ...target] = positionals;
	const dryRun = values["dry-run"] || process.env.npm_config_dry_run === "true";
	const yes = values.yes || process.env.npm_config_yes === "true";

	if (values.help) {
		console.log(HELP);
		return;
	}

	switch (command) {
		case "version":
			await version({ target, dryRun, yes });
			return;
		case "publish":
			await publish({ dryRun });
			return;
		case "check":
			check();
			return;
		default:
			console.log(HELP);
			process.exitCode = 1;
	}
};

try {
	await main();
} catch (error) {
	if (error instanceof Error && error.name === "ExitPromptError") {
		printMessage(icons.idle, "Canceled.\n");
	} else {
		printMessage(
			icons.failed,
			`${error instanceof Error ? error.message : String(error)}\n`,
		);
		process.exitCode = 1;
	}
}
