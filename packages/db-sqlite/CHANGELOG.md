# @lucidcms/sqlite

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

### Features:

- Reports the database's size to diagnostics, and writes a full database refuses fail with the `storage-full` `databaseCode`. ([ba93541](https://github.com/buildlucid/cms/commit/ba93541330210f64fde5c4aa6ceff6544e49d9b0))

### Bug Fixes:

- Transactions now take the write lock when they begin, so processes sharing a database file wait their turn instead of failing with `SQLITE_BUSY`. ([bfc716e](https://github.com/buildlucid/cms/commit/bfc716e9666fb4f0202905c25ec703372c83b727))

## v0.20.0-alpha.0

### Features:

- Added the `bigint` column type, which Lucid uses for file sizes.

### Breaking Changes:

- Renamed from `@lucidcms/db-sqlite` to `@lucidcms/sqlite`, and versions now match `@lucidcms/core`.
- Renamed `SQLiteAdapter` to `SqliteAdapter`.
- Close SQLite handles you pass directly to `sqlite()` yourself. Use a file path or factory for concurrent connections.

### Bug Fixes:

- Database schema checks now correctly recognize foreign keys that use multiple columns.
