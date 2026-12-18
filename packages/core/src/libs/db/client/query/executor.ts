import type { SimplifySingleResult as FirstResult } from "kysely";
import constants from "../../../../constants/constants.js";
import type { LucidErrorData } from "../../../../exports/types.js";
import { copy } from "../../../i18n/index.js";
import logger from "../../../logger/index.js";
import type { StandardSchemaV1 } from "../../../standard-schema/types.js";
import validateSchemaArray from "../../../standard-schema/validate-schema-array.js";
import validateSchema from "../../../standard-schema/validate-schema.js";
import type DatabaseAdapter from "../../adapter-base.js";
import QueryParameterLimitError from "../../query-parameter-limit-error.js";
import type { DatabaseConnection, KyselyDb } from "../../types.js";
import logValidationFailure from "./log-validation-failure.js";
import type { QueryStatement } from "./metadata.js";

export type ManagedQueryResult<T> =
	| { error: undefined; data: T }
	| { error: LucidErrorData; data: undefined };

export type QueryExecutionMeta = {
	method: string;
	executionTime: string;
	tableName: string;
};

export type QueryExecutionOptions = {
	method: string;
	tableName?: string;
};

export type ManagedExecution<T> = {
	response: ManagedQueryResult<T>;
	meta: QueryExecutionMeta;
};

export type QueryTerminalOptions<
	Schema extends StandardSchemaV1 = StandardSchemaV1,
> = {
	/** Validates each returned row. Accepts any Standard Schema. */
	schema?: Schema;
	defaultError?: Omit<Partial<LucidErrorData>, "issues" | "errors">;
};

export type FirstQueryTerminalOptions<
	Schema extends StandardSchemaV1 = StandardSchemaV1,
> = QueryTerminalOptions<Schema> & {
	required?: boolean;
};

const executionTime = (startedAt: number) =>
	`${(performance.now() - startedAt).toFixed(2)}ms`;

/** Shared terminals for single statements and explicit batches. */
export class ManagedRows<Row> {
	constructor(
		protected readonly execute: (
			collect: boolean,
		) => Promise<ManagedExecution<Row[]>>,
	) {}

	/** Runs the statement or all batches without collecting their results. */
	async run(): Promise<ManagedQueryResult<undefined>> {
		const { response } = await this.execute(false);
		if (response.error) return response;

		return { error: undefined, data: undefined };
	}

	/** Executes the query and optionally validates every returned row. */
	many<Schema extends StandardSchemaV1>(
		options: QueryTerminalOptions<Schema> & { schema: Schema },
	): Promise<ManagedQueryResult<Array<StandardSchemaV1.InferOutput<Schema>>>>;
	many(
		options?: QueryTerminalOptions & { schema?: undefined },
	): Promise<ManagedQueryResult<Row[]>>;
	async many(
		options: QueryTerminalOptions = {},
	): Promise<ManagedQueryResult<unknown>> {
		const execution = await this.execute(true);
		if (execution.response.error || !options.schema) return execution.response;

		const result = await validateSchemaArray(
			options.schema,
			execution.response.data,
		);
		if (!result.issues) {
			return { error: undefined, data: result.value };
		}

		logValidationFailure({ meta: execution.meta, issues: result.issues });
		return {
			data: undefined,
			error: {
				...options.defaultError,
				message:
					options.defaultError?.message ??
					copy("server:core.errors.validation.name"),
				type: options.defaultError?.type ?? "validation",
				status: options.defaultError?.status ?? 400,
				issues: result.issues,
			},
		};
	}
}

/** Only a single query has a meaningful first row. */
export class ManagedQuery<Output> extends ManagedRows<Output> {
	/** Executes the query, optionally requiring and validating its first row. */
	first<Schema extends StandardSchemaV1>(
		options: FirstQueryTerminalOptions<Schema> & {
			schema: Schema;
			required: true;
		},
	): Promise<ManagedQueryResult<StandardSchemaV1.InferOutput<Schema>>>;
	first<Schema extends StandardSchemaV1>(
		options: FirstQueryTerminalOptions<Schema> & {
			schema: Schema;
			required?: boolean;
		},
	): Promise<
		ManagedQueryResult<StandardSchemaV1.InferOutput<Schema> | undefined>
	>;
	first(
		options: FirstQueryTerminalOptions & {
			schema?: undefined;
			required: true;
		},
	): Promise<ManagedQueryResult<NonNullable<FirstResult<Output>>>>;
	first(
		options?: FirstQueryTerminalOptions & { schema?: undefined },
	): Promise<ManagedQueryResult<FirstResult<Output>>>;
	async first(
		options: FirstQueryTerminalOptions = {},
	): Promise<ManagedQueryResult<unknown>> {
		const execution = await this.execute(true);
		if (execution.response.error) return execution.response;

		const row = execution.response.data[0];
		if (options.required && row == null) {
			return {
				data: undefined,
				error: {
					...options.defaultError,
					status: options.defaultError?.status ?? 404,
				},
			};
		}

		if (!options.schema || row == null) {
			return { error: undefined, data: row };
		}

		const result = await validateSchema(options.schema, row);
		if (!result.issues) {
			return {
				error: undefined,
				data: result.value,
			};
		}

		logValidationFailure({ meta: execution.meta, issues: result.issues });
		return {
			data: undefined,
			error: {
				...options.defaultError,
				message:
					options.defaultError?.message ??
					copy("server:core.errors.validation.name"),
				type: options.defaultError?.type ?? "validation",
				status: options.defaultError?.status ?? 400,
				issues: result.issues,
			},
		};
	}
}

export type QueryFactory<Output> = (db: KyselyDb) => QueryStatement<Output>;

/** Executes a query and provides the shared Lucid logging/error envelope. */
export const executeManagedQuery = async <T>(
	execute: () => Promise<T>,
	options: QueryExecutionOptions,
	adapter: DatabaseAdapter,
	getPoolStats?: DatabaseConnection["getPoolStats"],
): Promise<ManagedExecution<T>> => {
	const startedAt = performance.now();

	try {
		const data = await execute();
		const elapsed = executionTime(startedAt);
		logger.debug({
			event: "query.execution.completed",
			message: "Query execution completed",
			scope: constants.logScopes.query,
			data: {
				table: options.tableName ?? "unknown",
				method: options.method,
				executionTime: elapsed,
			},
		});

		return {
			response: { error: undefined, data },
			meta: {
				method: options.method,
				executionTime: elapsed,
				tableName: options.tableName ?? "unknown",
			},
		};
	} catch (error) {
		const elapsed = executionTime(startedAt);
		const databaseCode =
			error instanceof QueryParameterLimitError
				? "parameter-limit"
				: adapter.classifyError?.(error);
		//* A full database needs someone to free space, so it has its own event and message.
		const storageFull = databaseCode === "storage-full";
		logger.error({
			error,
			event: storageFull ? "db.storage.full" : "query.execution.failed",
			message: storageFull
				? "Database storage is full"
				: "Query execution failed",
			scope: constants.logScopes.query,
			data: {
				table: options.tableName ?? "unknown",
				method: options.method,
				executionTime: elapsed,
				databaseCode,
				pool: getPoolStats?.(),
				errorMessage:
					error instanceof Error ? error.message : "An unknown error occurred",
			},
		});

		return {
			response: {
				data: undefined,
				error: {
					message: storageFull
						? copy("server:core.database.storage.full")
						: copy(
								"server:core.errors.unknown",
								error instanceof Error
									? { defaultMessage: error.message }
									: undefined,
							),
					status: storageFull ? 507 : 500,
					databaseCode,
				},
			},
			meta: {
				method: options.method,
				executionTime: elapsed,
				tableName: options.tableName ?? "unknown",
			},
		};
	}
};
