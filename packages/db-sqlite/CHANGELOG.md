# @lucidcms/sqlite

## v0.20.0-alpha.0

### Features:

- Added the `bigint` column type, which Lucid uses for file sizes.

### Breaking Changes:

- Renamed from `@lucidcms/db-sqlite` to `@lucidcms/sqlite`, and versions now match `@lucidcms/core`.
- Renamed `SQLiteAdapter` to `SqliteAdapter`.
- Close SQLite handles you pass directly to `sqlite()` yourself. Use a file path or factory for concurrent connections.

### Bug Fixes:

- Database schema checks now correctly recognize foreign keys that use multiple columns.
