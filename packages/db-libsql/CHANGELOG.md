# @lucidcms/libsql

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

- Added the `bigint` column type, which Lucid uses for file sizes.

### Breaking Changes:

- Renamed from `@lucidcms/db-libsql` to `@lucidcms/libsql`, and versions now match `@lucidcms/core`.
- Renamed `LibSQLAdapter` to `LibsqlAdapter`.

### Bug Fixes:

- Database schema checks now correctly recognize foreign keys that use multiple columns.
