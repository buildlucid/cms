# Lucid CMS - Durable SQLite Database Adapter

> The official SQLite-backed Cloudflare Durable Object database adapter for Lucid CMS

**Experimental.** Lucid and the toolkit run in your Worker. Kysely sends compiled SQL and bound values to one named Durable Object. A read takes one RPC call per SQL statement.

## Installation

```bash
npm install @lucidcms/durable-sqlite @lucidcms/cloudflare
```

## Setup

```typescript
import { cloudflare } from "@lucidcms/cloudflare";
import { defineConfig } from "@lucidcms/core";
import { durableSqlite } from "@lucidcms/durable-sqlite";

export default defineConfig({
  runtime: cloudflare,
  db: durableSqlite,
  config: () => ({
    url: "https://cms.example.com",
    // ...other config
  }),
});
```

Lucid adds the `LucidSqlite` export and binding to the Worker. Astro projects use the same configuration with [`withLucid`](../runtime-cloudflare/README.md#astro).

## Configuration

Both `db: durableSqlite` and `db: durableSqlite()` use the defaults.

| Option             | Default                | Description                                                                                                                             |
| ------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `binding`          | `LUCID_DB`             | Durable Object namespace binding                                                                                                        |
| `name`             | `lucid`                | Object name within the namespace. Changing it selects a different database.                                                             |
| `maxDatabaseBytes` | `10_000_000_000`       | Lower byte limit for storage warnings and Diagnostics. Hosted sites also use the live plan limit. This option does not restrict writes. |
| `worker`           | Current Worker         | Name of the Worker that exports `LucidSqlite`                                                                                           |
| `locationHint`     | Near the first request | Region for a new database, such as `weur`                                                                                               |
| `jurisdiction`     | None                   | Keeps the data inside a jurisdiction, such as `eu`. Changing it selects a different database.                                           |

For a separate content Worker, use `durableSqlite({ worker: "my-cms" })` with the primary Worker's name and the same object name. Reserve that object for Lucid. A database reset clears its entire storage. Set the Cloudflare runtime's [`primaryWorker`](../runtime-cloudflare/README.md#job-scheduler) to the same name too, so the content Worker's writes wake the primary Worker's job scheduler.

To set the options per environment, pass a callback that reads them from Lucid's resolved env:

```typescript
db: durableSqlite((env) => ({
  locationHint: env.LUCID_DB_LOCATION_HINT,
  jurisdiction: env.LUCID_DB_JURISDICTION,
})),
```

The build reads `binding` and `worker` from the build's environment, because Lucid writes them into the Worker's configuration. Code that runs on your machine against the deployed database, such as plugin commands with `--remote` and `lucidcms dev --remote`, reads `name` and `jurisdiction` from your local environment. Keep them the same as the deployed values, or the command reaches a different, empty database.

## Location

Cloudflare creates the database near the first request that uses it, and it stays there. Set `locationHint` to choose the region of a new database instead. It has no effect on an existing one.

Set `locationHint` before the first deploy. The first request to a new Worker can come from anywhere, including automated scanners that find a new address within minutes. A database far from the Worker adds a round trip to every query.

Set `jurisdiction` to store and process the data only inside that jurisdiction. A jurisdiction has its own objects, so adding or changing it later starts an empty database. Every Worker that shares the database needs the same `name` and `jurisdiction`. Local development ignores it and logs a warning, as workerd has no jurisdictions.

## Migrations

Run `lucidcms migrate` for the local database. For the deployed database, deploy the primary Worker, then run `lucidcms migrate --remote` in the standalone or Astro project. The command runs in the deployed Worker, with the code you deployed. `lucidcms dev --remote` connects to the deployed database too, but only warns about its pending migrations.

Each migration commits in its own transaction with its history row, as a whole run can outlast the 25 second transaction limit. If one fails, the migrations before it stay applied and the next `lucidcms migrate` continues from the failed one.

Code on your machine, such as `lucidcms dev --remote` and plugin commands, reaches the deployed database through the private `LucidSqliteService` entrypoint, which grants full database access. Only bind trusted Workers to it.

With Astro, leave `LUCID_DB` to `withLucid`. It connects to the deployed service for `--remote` commands and keeps the local Durable Object for `astro dev`.

## Transactions

Writes use Cloudflare storage transactions, and other requests to the database wait until a transaction finishes. Use the transaction's toolkit for every operation inside it. Each transaction, including its savepoints, can run for 25 seconds, so keep slow external work outside it. If a commit reply is lost, check the stored data before retrying.

## Limits

Cloudflare [limits each statement](https://developers.cloudflare.com/durable-objects/platform/limits/#sql-storage-limits) to 100 bound parameters. Use `context.db.batch()` for queries built from a list of items, as it splits them into statements that fit. Run the batch inside a transaction when all writes must succeed together. A single statement, including raw SQL, must still fit the limit.
