# Lucid CMS - Postgres Database Adapter

> The official Postgres database adapter for Lucid CMS

The Lucid CMS Postgres database adapter allows you to use PostgreSQL as your database. This registers a postgres dialect for [Kysely](https://kysely.dev/) under the hood and makes use of the [Postgres](https://github.com/porsager/postgres) library.

## Installation

```bash
npm install @lucidcms/postgres
```

## Setup

To use the Postgres database adapter, you need to add it to your Lucid CMS config file. You'll need to provide a PostgreSQL connection URL at a minimum.

```typescript
import { defineConfig } from "@lucidcms/core";
import { node } from "@lucidcms/node";
import { postgres } from "@lucidcms/postgres";

export default defineConfig({
  runtime: node,
  db: postgres,
  config: () => ({
    url: "https://cms.example.com",
    // ...other config
  }),
});
```

## Configuration

The no-call `db: postgres` form reads `DATABASE_URL` from Lucid's resolved env. You can also pass a configuration object or env callback via `postgres()`:

```ts
{
    url: string,
    ...postgresClientOptions,
}
```

This uses the [Postgres](https://github.com/porsager/postgres) library under the hood, so every property other than `url` is passed directly through as a Postgres client option.

## Timeouts

Lucid waits up to 5 seconds for a pooled connection (`queue_timeout`), allows 10 seconds to establish a connection (`connect_timeout`) and closes idle connections after 60 seconds (`idle_timeout`). The queue wait includes time spent opening a connection. Override these values in seconds in your adapter options or database URL.

These limits do not stop a running query. Set PostgreSQL's `statement_timeout` for your application role if you need a query deadline. Allow migrations enough time to finish.

## Connection poolers

Leave named prepared statements enabled with [Cloudflare Hyperdrive](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/postgres-js/) and with PgBouncer when [`max_prepared_statements`](https://www.pgbouncer.org/config.html#max_prepared_statements) is greater than zero. If your pooler does not support named prepared statements, disable them in the adapter.

```ts
db: postgres((env) => ({
  url: env.DATABASE_URL,
  prepare: false,
})),
```

Migrations take a session-level lock, which a transaction-mode pooler can't hold. Run `lucidcms migrate` against a direct connection or a session-mode pooler, for example by setting `DATABASE_URL` to the direct connection for that command.
