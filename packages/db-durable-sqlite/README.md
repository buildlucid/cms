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

| Option    | Default        | Description                                                                 |
| --------- | -------------- | --------------------------------------------------------------------------- |
| `binding` | `LUCID_DB`     | Durable Object namespace binding                                            |
| `name`    | `lucid`        | Object name within the namespace. Changing it selects a different database. |
| `worker`  | Current Worker | Name of the Worker that exports `LucidSqlite`                               |

For a separate content Worker, use `durableSqlite({ worker: "my-cms" })` with the primary Worker's name and the same object name. Reserve that object for Lucid. A database reset clears its entire storage.

## Migrations

Run `lucidcms migrate` for the local database. After deploying the primary Worker, standalone projects can run `lucidcms migrate --remote` for the deployed database. This also connects the command to other remote bindings.

Remote commands reach the database through the private `LucidSqliteService` entrypoint, which grants full database access. Only bind trusted Workers to it.

Astro projects don't support `--remote`. For the remote command only, override `LUCID_DB` in `cloudflare.config.ts` with `bindings.worker()` from `cf/config`. Set `worker` to the deployed Worker's name, `exportName` to `"LucidSqliteService"` and `dev` to `{ remote: true }`. Keep the Durable Object namespace binding for local development and deployment.

## Transactions

Writes use Cloudflare storage transactions, and other requests to the database wait until a transaction finishes. Use the transaction's toolkit for every operation inside it. Each transaction, including its savepoints, can run for 25 seconds, so keep slow external work outside it. If a commit reply is lost, check the stored data before retrying.

## Limits

Cloudflare [limits each statement](https://developers.cloudflare.com/durable-objects/platform/limits/#sql-storage-limits) to 100 bound parameters. Use `context.db.batch()` for queries built from a list of items, as it splits them into statements that fit. Run the batch inside a transaction when all writes must succeed together. A single statement, including raw SQL, must still fit the limit.
