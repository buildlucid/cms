# @lucidcms/postgres

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

### Features:

- Reports the database's size to diagnostics, and writes a full database refuses fail with the `storage-full` `databaseCode`. ([ba93541](https://github.com/buildlucid/cms/commit/ba93541330210f64fde5c4aa6ceff6544e49d9b0))

## v0.20.0-alpha.0

### Features:

- Added the `bigint` column type, read as numbers, which Lucid uses for file sizes over 2 GiB.
- Diagnostics and failed query logs now show how many connections are in use, how many are idle and how many requests are waiting.

### Breaking Changes:

- Renamed from `@lucidcms/db-postgres` to `@lucidcms/postgres`, and versions now match `@lucidcms/core`.
- Updated `postgres` to v4 and `kysely-postgres-js` to v5. Queries now use named prepared statements, so set `prepare: false` only for poolers without named statement support. Run migrations over a direct or session-mode connection.
- Set default timeouts of 5 seconds for a pooled connection, 10 seconds to connect and 60 seconds for idle connections.

### Bug Fixes:

- Database schema checks now correctly recognize foreign keys that use multiple columns.
- Fixed `NOW()` defaults on collection `timestamptz` columns being stored as a fixed date, which made every migration report changed defaults.
- Fixed JSON values being encoded twice, so `jsonb` columns held strings instead of objects and arrays.
- Fixed migrations and `lucidcms dev` start-up getting slow on projects with many collections. Reading the database schema took seconds and now takes milliseconds.
