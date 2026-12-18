import { Command, CompiledQuery, ControlledTransaction, sql } from "kysely";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import QueryCountPlugin from "../../libs/db/client/query/count-plugin.js";
import UnknownCommitError from "../../libs/db/unknown-commit-error.js";
import { copy, createTranslationStore } from "../../libs/i18n/index.js";
import getTestConfig from "../test-helpers/get-test-config.js";
import createServiceContext from "./create-service-context.js";
import {
	startTransaction,
	afterCommit,
	afterRollback,
	afterTransaction,
	transactional,
} from "./transactions/index.js";
import type { ServiceContext } from "./types.js";

const fixture = getTestConfig();
let context: ServiceContext;
const failure = {
	status: 400,
	message: copy("server:core.errors.default.message"),
};
const insert = async (context: ServiceContext, key: string) => {
	await context.db.kysely
		.insertInto("lucid_collections")
		.values({ key })
		.execute();
};
const exists = async (key: string) =>
	Boolean(
		await context.db.kysely
			.selectFrom("lucid_collections")
			.select("key")
			.where("key", "=", key)
			.executeTakeFirst(),
	);

beforeAll(async () => {
	const config = await fixture.getConfig();
	context = createServiceContext({
		config,
		database: await fixture.getDatabase(),
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: {},
		}),
	});
	await fixture.migrate();
});
afterAll(() => fixture.destroy());

test("commits a new transaction and returns the operation's data", async () => {
	const result = await transactional(async (transaction) => {
		expect(transaction.db.isTransaction).toBe(true);
		await insert(transaction, "tx_commit");
		return { error: undefined, data: { key: "tx_commit" } };
	})(context);
	expect(result.data).toEqual({ key: "tx_commit" });
	expect(await exists("tx_commit")).toBe(true);
});

test("rolls back a returned error without throwing it", async () => {
	const result = await transactional(async (transaction) => {
		await insert(transaction, "tx_return_error");
		return { error: failure, data: undefined };
	})(context);
	expect(result.error).toBe(failure);
	expect(await exists("tx_return_error")).toBe(false);
});

test("rolls back an unexpected exception and rethrows the same error", async () => {
	const error = new Error("Unexpected transaction failure.");
	await expect(
		transactional(async (transaction) => {
			await insert(transaction, "tx_throw");
			throw error;
		})(context),
	).rejects.toBe(error);
	expect(await exists("tx_throw")).toBe(false);
});

test("reuses the caller's transaction unless isolation is requested", async () => {
	const result = await transactional(async (parent) => {
		const child = await transactional(async (transaction) => {
			expect(transaction).toBe(parent);
			await insert(transaction, "tx_reused");
			return { error: failure, data: undefined };
		})(parent);
		expect(child.error).toBe(failure);
		return { error: undefined, data: undefined };
	})(context);
	expect(result.error).toBeUndefined();
	expect(await exists("tx_reused")).toBe(true);
});

test.each(["returned", "thrown"])(
	"isolates a %s failure while the caller commits its own work",
	async (mode) => {
		const key = `tx_isolated_${mode}`;
		const error = new Error("Unexpected savepoint failure.");
		const result = await transactional(async (parent) => {
			await insert(parent, `${key}_before`);
			const child = transactional(
				async (transaction) => {
					await insert(transaction, key);
					if (mode === "thrown") throw error;

					return { error: failure, data: undefined };
				},
				{ isolate: true },
			)(parent);
			if (mode === "thrown") {
				await expect(child).rejects.toBe(error);
			} else {
				expect((await child).error).toBe(failure);
			}
			await insert(parent, `${key}_after`);
			return { error: undefined, data: undefined };
		})(context);
		expect(result.error).toBeUndefined();
		expect(await exists(key)).toBe(false);
		expect(await exists(`${key}_before`)).toBe(true);
		expect(await exists(`${key}_after`)).toBe(true);
	},
);

test("an isolated success still rolls back when the caller's transaction fails", async () => {
	const result = await transactional(async (parent) => {
		const child = await transactional(
			async (transaction) => {
				await insert(transaction, "tx_child_success");
				return { error: undefined, data: undefined };
			},
			{ isolate: true },
		)(parent);
		expect(child.error).toBeUndefined();
		return { error: failure, data: undefined };
	})(context);
	expect(result.error).toBe(failure);
	expect(await exists("tx_child_success")).toBe(false);
});

test("work queued after commit waits for the commit, and is dropped on rollback", async () => {
	const ran: string[] = [];

	await transactional(async (transaction) => {
		await afterCommit(transaction, async () => {
			ran.push("committed");
		});
		expect(ran).toEqual([]);
		return { error: undefined, data: undefined };
	})(context);
	await transactional(async (transaction) => {
		await afterCommit(transaction, async () => {
			ran.push("rolled back");
		});
		return { error: failure, data: undefined };
	})(context);
	await afterCommit(context, async () => {
		ran.push("no transaction");
	});

	expect(ran).toEqual(["committed", "no transaction"]);
});

test("work queued by work running after the commit runs too", async () => {
	const ran: string[] = [];

	await transactional(async (transaction) => {
		await afterCommit(transaction, async () => {
			await afterCommit(transaction, async () => {
				ran.push("queued after commit");
			});
		});
		return { error: undefined, data: undefined };
	})(context);

	expect(ran).toEqual(["queued after commit"]);
});

test("work queued for a rollback runs only when the transaction rolls back", async () => {
	const ran: string[] = [];

	await transactional(async (transaction) => {
		afterRollback(transaction, async () => {
			ran.push("committed");
		});
		return { error: undefined, data: undefined };
	})(context);
	await transactional(async (transaction) => {
		afterRollback(transaction, async () => {
			ran.push("rolled back");
		});
		return { error: failure, data: undefined };
	})(context);
	afterRollback(context, async () => {
		ran.push("no transaction");
	});

	expect(ran).toEqual(["rolled back"]);
});

test("work queued for a rollback runs newest first, undoing in reverse", async () => {
	const ran: string[] = [];

	await transactional(async (transaction) => {
		for (const step of ["stored", "moved"]) {
			afterRollback(transaction, async () => {
				ran.push(`undo ${step}`);
			});
		}
		return { error: failure, data: undefined };
	})(context);

	expect(ran).toEqual(["undo moved", "undo stored"]);
});

test("queued work that fails doesn't stop the work queued with it", async () => {
	const ran: string[] = [];
	const failing = async () => {
		throw new Error("Queued work failed");
	};

	await transactional(async (transaction) => {
		await afterCommit(transaction, failing);
		await afterCommit(transaction, async () => {
			ran.push("after commit");
		});
		return { error: undefined, data: undefined };
	})(context);
	await transactional(async (transaction) => {
		afterRollback(transaction, async () => {
			ran.push("after rollback");
		});
		//* queued last, so it runs first
		afterRollback(transaction, failing);
		return { error: failure, data: undefined };
	})(context);

	expect(ran).toEqual(["after commit", "after rollback"]);
});

test.each(["committed", "rolled back"])(
	"a kept savepoint's work queued after it returns still runs when the caller's transaction is %s",
	async (outcome) => {
		const ran: string[] = [];
		await transactional(async (parent) => {
			await using child = await startTransaction(parent);
			await child.commit();
			await afterCommit(child.context, async () => {
				ran.push("committed");
			});
			afterRollback(child.context, async () => {
				ran.push("rolled back");
			});
			return outcome === "committed"
				? { error: undefined, data: undefined }
				: { error: failure, data: undefined };
		})(context);

		expect(ran).toEqual([outcome]);
	},
);

test.each(["committed", "rolled back"])(
	"work queued on a plugin copy of a transaction's client runs when the transaction is %s",
	async (outcome) => {
		const ran: string[] = [];

		await transactional(async (transaction) => {
			const counted = {
				...transaction,
				db: transaction.db.withPlugin(new QueryCountPlugin()),
			};
			await afterCommit(counted, async () => {
				ran.push("committed");
			});
			afterRollback(counted, async () => {
				ran.push("rolled back");
			});
			return outcome === "committed"
				? { error: undefined, data: undefined }
				: { error: failure, data: undefined };
		})(context);

		expect(ran).toEqual([outcome]);
	},
);

test("a lost commit reply runs only unconditional cleanup", async () => {
	const ran: string[] = [];
	await using tx = await startTransaction(context);
	await afterCommit(tx.context, async () => ran.push("commit"));
	afterRollback(tx.context, async () => ran.push("rollback"));
	await afterTransaction(tx.context, async () => ran.push("finished"));
	using commit = vi
		.spyOn(ControlledTransaction.prototype, "commit")
		.mockReturnValueOnce(
			new Command<void>(async () => {
				throw new UnknownCommitError(new Error("Lost RPC connection"));
			}),
		);
	await expect(tx.commit()).rejects.toBeInstanceOf(UnknownCommitError);
	expect(commit).toHaveBeenCalledOnce();
	expect(ran).toEqual(["finished"]);
});

test("a failed commit undoes queued work and releases the connection", async () => {
	const ran: string[] = [];
	await sql`create table deferred_child (id text references lucid_collections(key) deferrable initially deferred)`.execute(
		context.db.kysely,
	);
	await using tx = await startTransaction(context);
	await sql`insert into deferred_child values (-1)`.execute(
		tx.context.db.kysely,
	);
	afterRollback(tx.context, async () => {
		ran.push("rollback");
	});
	await afterCommit(tx.context, async () => {
		ran.push("commit");
	});
	await expect(tx.commit()).rejects.toThrow();
	expect(ran).toEqual(["rollback"]);
	expect(
		(await sql`select * from deferred_child`.execute(context.db.kysely)).rows,
	).toEqual([]);
});

test("a parent cannot commit an unfinished child and a closed child cannot write", async () => {
	await using parent = await startTransaction(context);
	await using child = await startTransaction(parent.context);
	await insert(child.context, "child_unfinished");
	const client = child.context.db.kysely;
	const counted = child.context.db.withPlugin(new QueryCountPlugin());
	const query = CompiledQuery.raw(
		"insert into lucid_collections (key) values ('wrong_scope')",
	);
	await expect(parent.commit()).rejects.toThrow("open savepoint");
	await expect(parent.context.db.kysely.executeQuery(query)).rejects.toThrow(
		"open savepoint",
	);
	await expect(insert(parent.context, "wrong_scope")).rejects.toThrow(
		"open savepoint",
	);
	await expect(startTransaction(parent.context)).rejects.toThrow(
		"open savepoint",
	);
	await child.rollback();
	await expect(client.executeQuery(query)).rejects.toThrow("no longer open");
	await expect(counted.kysely.executeQuery(query)).rejects.toThrow(
		"no longer open",
	);
	await expect(insert(child.context, "child_closed")).rejects.toThrow(
		"no longer open",
	);
	await parent.commit();
	expect(await exists("child_unfinished")).toBe(false);
	expect(await exists("child_closed")).toBe(false);
});

/** Runs `fill` with the test database capped at its current size, so a write that grows it fails. */
const withFullDatabase = async (fill: () => Promise<void>) => {
	const { client } = await fixture.getDatabase();
	const { rows } = await sql<{ page_count: number }>`PRAGMA page_count`.execute(
		client,
	);
	await sql
		.raw(`PRAGMA max_page_count = ${rows[0]?.page_count}`)
		.execute(client);
	try {
		await fill();
	} finally {
		await sql`PRAGMA max_page_count = 4294967294`.execute(client);
	}
};

test("a write that fills the database returns its storage-full error after the rollback", async () => {
	await withFullDatabase(async () => {
		const result = await transactional((transaction) =>
			transaction.db
				.query("test.fill", (db) =>
					db
						.insertInto("lucid_collections")
						.values({ key: "x".repeat(100_000) }),
				)
				.run(),
		)(context);
		expect(result.error).toMatchObject({
			status: 507,
			message: copy("server:core.database.storage.full"),
			databaseCode: "storage-full",
		});
	});
});

test("a savepoint that fills the database returns its storage-full error and ends the caller's transaction", async () => {
	await withFullDatabase(async () => {
		await using parent = await startTransaction(context);
		const result = await transactional(
			(transaction) =>
				transaction.db
					.query("test.fill", (db) =>
						db
							.insertInto("lucid_collections")
							.values({ key: "y".repeat(100_000) }),
					)
					.run(),
			{ isolate: true },
		)(parent.context);
		expect(result.error).toMatchObject({
			status: 507,
			databaseCode: "storage-full",
		});

		//* SQLite may have ended the whole transaction, so carrying on could write outside one
		await expect(insert(parent.context, "after_full")).rejects.toThrow(
			"can no longer be used",
		);
		await expect(parent.commit()).rejects.toThrow("can no longer be used");
	});
	expect(await exists("after_full")).toBe(false);
});
