import {
	QueryParameterLimitError,
	UnknownCommitError,
} from "@lucidcms/core/extension";
import type { CompiledQuery, DatabaseConnection, QueryResult } from "kysely";
import { MAX_QUERY_PARAMETERS } from "../constants.js";
import type { DurableSqliteDatabase } from "../types.js";
import bindParameter from "../utils/bind-parameter.js";

type Transaction = Awaited<ReturnType<DurableSqliteDatabase["begin"]>>;

/** Each independent query goes straight to the object. Transactions keep their own RPC handle. */
export default class DurableSqliteConnection implements DatabaseConnection {
	readonly #database: DurableSqliteDatabase;
	#transaction?: Promise<Transaction>;
	readonly #savepoints: Transaction[] = [];
	#closed = false;

	constructor(database: DurableSqliteDatabase) {
		this.#database = database;
	}

	async executeQuery<R>({
		sql,
		parameters,
	}: CompiledQuery): Promise<QueryResult<R>> {
		if (this.#closed) {
			throw new Error("The Durable SQLite connection is closed.");
		}
		if (parameters.length > MAX_QUERY_PARAMETERS) {
			throw new QueryParameterLimitError(
				`Durable SQLite received ${parameters.length} bound parameters after compilation. The limit is ${MAX_QUERY_PARAMETERS} per statement.`,
			);
		}
		const target = this.#transaction
			? (this.#savepoints.at(-1) ?? (await this.#transaction))
			: this.#database;
		// RPC results hold their handle until disposed. Their values are plain data, which outlive it.
		using result = await target.query(sql, parameters.map(bindParameter));
		const { rows, numAffectedRows, insertId }: QueryResult<unknown> = result;
		// Kysely infers the row shape from the query. The RPC response only knows SQLite values.
		// oxlint-disable-next-line typescript/consistent-type-assertions -- the row shape comes from the query, not the RPC response
		return { rows, numAffectedRows, insertId } as QueryResult<R>;
	}

	async *streamQuery<R>(query: CompiledQuery, chunkSize: number) {
		if (!Number.isSafeInteger(chunkSize) || chunkSize < 1) {
			throw new RangeError("The stream chunk size must be a positive integer.");
		}
		const { rows } = await this.executeQuery<R>(query);
		for (let offset = 0; offset < rows.length; offset += chunkSize) {
			yield { rows: rows.slice(offset, offset + chunkSize) };
		}
	}

	/** Asks the object for its database size. An open transaction would hold the call until it ends. */
	databaseSize() {
		if (this.#transaction) {
			throw new Error("Read the Durable SQLite size outside a transaction.");
		}
		return this.#database.databaseSize();
	}

	async beginTransaction() {
		if (this.#closed || this.#transaction) {
			throw new Error(
				"Cannot start a transaction on this Durable SQLite connection.",
			);
		}

		// A client can be destroyed while the object is waiting for another writer.
		this.#transaction = this.#database.begin();
		try {
			await this.#transaction;
		} catch (error) {
			this.#transaction = undefined;
			throw error;
		}
	}

	async startSavepoint() {
		if (!this.#transaction || this.#closed) {
			throw new Error("No active Durable SQLite transaction.");
		}
		const parent = this.#savepoints.at(-1) ?? (await this.#transaction);
		const child = await parent.savepoint();
		this.#savepoints.push(child);

		return {
			commit: () => this.#finishSavepoint(child, "commit"),
			rollback: () => this.#finishSavepoint(child, "rollback"),
		};
	}

	/** A rollback also discards any nested savepoints. Committing requires the innermost handle. */
	async #finishSavepoint(child: Transaction, action: "commit" | "rollback") {
		const index = this.#savepoints.indexOf(child);
		if (action === "rollback" && index === -1) return;
		if (
			this.#closed ||
			index === -1 ||
			(action === "commit" && this.#savepoints.at(-1) !== child)
		) {
			throw new Error("The Durable SQLite savepoint is not active.");
		}

		try {
			if (action === "rollback") {
				await this.#rollbackSavepoints(index);
			} else {
				using result = await child.commit();
				if (!result.committed) throw new Error(result.message);
				this.#savepoints.pop();
				child[Symbol.dispose]();
			}
		} catch (error) {
			// An uncertain savepoint result makes the whole transaction unusable.
			await this.close();
			throw error;
		}
	}

	/** Each nested storage transaction blocks calls to its parent until it finishes. */
	async #rollbackSavepoints(depth: number) {
		while (this.#savepoints.length > depth) {
			const child = this.#savepoints.pop();
			if (!child) break;
			using handle = child;
			await handle.rollback();
		}
	}

	async commitTransaction() {
		if (!this.#transaction || this.#closed) {
			throw new Error("No active Durable SQLite transaction.");
		}
		if (this.#savepoints.length) {
			throw new Error("Finish the open savepoint first.");
		}

		using transaction = await this.#transaction;
		try {
			using result = await transaction.commit().catch((cause: unknown) => {
				throw new UnknownCommitError(cause);
			});
			if (!result.committed) throw new Error(result.message);
		} catch (error) {
			this.#closed = true;
			throw error;
		} finally {
			this.#transaction = undefined;
		}
	}

	async rollbackTransaction() {
		if (!this.#transaction) return;
		using transaction = await this.#transaction;
		try {
			await this.#rollbackSavepoints(0);
			await transaction.rollback();
		} catch (error) {
			this.#closed = true;
			throw error;
		} finally {
			this.#transaction = undefined;
			for (const child of this.#savepoints) child[Symbol.dispose]();
			this.#savepoints.length = 0;
		}
	}

	async close() {
		this.#closed = true;
		if (this.#transaction) await this.rollbackTransaction();
	}
}
