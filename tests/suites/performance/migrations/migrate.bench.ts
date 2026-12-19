import path from "node:path";
import {
	benchmark,
	type BenchmarkContext,
	type Metric,
	runMeasured,
} from "#harness/performance";
import type { SchemaStepKey } from "#shared/config/migrations/steps";

const time = async (
	context: BenchmarkContext,
	options: { url: string; args: string[]; step?: SchemaStepKey; name: string },
): Promise<number> => {
	const run = await runMeasured({
		command: "lucidcms",
		args: options.args,
		cwd: context.setup.directory,
		env: {
			...context.env,
			HARNESS_DATABASE_URL: options.url,
			...(options.step ? { HARNESS_SCHEMA_STEP: options.step } : {}),
		},
		log: path.join(context.work, `${options.name}.log`),
	});
	return run.durationMs;
};

const warmUp = async (context: BenchmarkContext): Promise<void> => {
	const database = await context.database();
	try {
		await time(context, {
			url: database.url,
			args: ["migrate", "--yes"],
			name: "migrate-warm-up",
		});
	} finally {
		await database.destroy();
	}
};

const duration = (label: string, value: number): Metric => ({
	label,
	unit: "ms",
	value,
});

benchmark<void>({
	id: "migrate",
	warmups: 0,
	prepare: warmUp,
	sample: async (context) => {
		const database = await context.database();
		try {
			const run = (name: string, ...args: string[]) =>
				time(context, { url: database.url, args, name: `migrate-${name}` });

			return {
				fresh: duration(
					"Migrate an empty database",
					await run("fresh", "migrate", "--yes"),
				),
				unchanged: duration(
					"Migrate with nothing to do",
					await run("unchanged", "migrate"),
				),
				status: duration(
					"Check the migration status",
					await run("status", "migrate:status"),
				),
			};
		} finally {
			await database.destroy();
		}
	},
});

benchmark<void>({
	id: "migrate.large",
	warmups: 0,
	prepare: async (context) => {
		if (context.setup.runtime === "node") {
			await warmUp(context);
		}
	},
	sample: async (
		context: BenchmarkContext,
	): Promise<Record<string, Metric>> => {
		if (context.setup.runtime !== "node") {
			return {};
		}

		const database = await context.database();
		try {
			const run = (name: string, step: SchemaStepKey) =>
				time(context, {
					url: database.url,
					args: ["migrate", "--yes"],
					step,
					name: `migrate-large-${name}`,
				});

			return {
				fresh: duration(
					"Migrate 50 collections into an empty database",
					await run("fresh", "large"),
				),
				changed: duration(
					"Add a field to 50 collections",
					await run("changed", "large/changed"),
				),
			};
		} finally {
			await database.destroy();
		}
	},
});
