import pc from "picocolors";
import type { Check } from "../types.ts";

export const icons = {
	done: pc.green("✓"),
	failed: pc.red("✗"),
	warning: pc.yellow("!"),
	change: pc.cyan("↑"),
	note: pc.magenta("✎"),
	idle: pc.dim("·"),
	next: pc.cyan("→"),
};

export type Row = {
	icon: string;
	label: string;
	detail?: string;
};

/** Prints a command's title, marked when nothing will be changed. */
export const printTitle = (title: string, dryRun = false) => {
	const mark = dryRun ? `  ${pc.black(pc.bgYellow(" DRY RUN "))}` : "";
	console.log(`\n${pc.cyan("◆")} ${pc.bold(title)}${mark}`);
};

/** Prints a heading with a row for each item, lining up their details. */
export const printSection = (title: string, rows: Row[]) => {
	const width = Math.max(...rows.map((row) => row.label.length));

	console.log(`\n  ${pc.bold(title)}`);
	for (const row of rows) {
		console.log(
			row.detail
				? `  ${row.icon} ${row.label.padEnd(width)}  ${pc.dim(row.detail)}`
				: `  ${row.icon} ${row.label}`,
		);
	}
};

/** Prints checks with a hint for each one that failed. */
export const printChecks = (checks: Check[]) => {
	printSection(
		"Checks",
		checks.map((check) => ({
			icon: check.passed ? icons.done : icons.failed,
			label: check.label,
			detail: check.passed ? undefined : check.hint,
		})),
	);
};

/** Describes a release notes file, with a warning when it's empty. */
export const getNotesRow = (notes: { path: string; length: number }): Row =>
	notes.length > 0
		? {
				icon: icons.note,
				label: notes.path,
				detail: `${notes.length.toLocaleString("en")} characters`,
			}
		: {
				icon: icons.warning,
				label: notes.path,
				detail: "Empty. No changelog has notes for this release",
			};

/** Prints numbered steps for the person to do next. */
export const printNext = (steps: string[]) => {
	console.log(`\n  ${pc.bold("Next")}`);
	for (const [index, step] of steps.entries()) {
		console.log(`  ${pc.cyan(`${index + 1}.`)} ${step}`);
	}
	console.log();
};

export const printMessage = (icon: string, message: string) => {
	console.log(`\n  ${icon} ${message}`);
};
