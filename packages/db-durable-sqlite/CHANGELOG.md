# @lucidcms/durable-sqlite

## v0.21.0-alpha.3

### Features:

- Added `contentGeneration` and `lastContentChange` to the platform database. Store responses under the generation, and render one again when the last change to its cache tags is newer than it. Sign-ins, jobs and unrelated content no longer clear stored pages. ([639664b](https://github.com/buildlucid/cms/commit/639664b0e0dd1b8557180a69d6ee98898d7d99b0))

## v0.21.0-alpha.2

### Features:

- Set `maxDatabaseBytes` to show a lower database limit in diagnostics and storage warnings. Lucid hosting supplies the plan limit automatically. ([ac95d37](https://github.com/buildlucid/cms/commit/ac95d37d8b2ddd564bc0c848ab1b21aa7f24ecb6))

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

### Features:

- Added the `locationHint` and `jurisdiction` options, for choosing where a new database lives. ([14e744c](https://github.com/buildlucid/cms/commit/14e744c309e0f9166eb5863f9e39ff372ff72430))
- `durableSqlite` now also takes a callback that reads its options from env. ([517daee](https://github.com/buildlucid/cms/commit/517daeefea97c64f7aa22c2d2139e1a543383159))
- Reports the database's size against Cloudflare's limit to diagnostics, and writes a full database refuses fail with the `storage-full` `databaseCode`. ([ba93541](https://github.com/buildlucid/cms/commit/ba93541330210f64fde5c4aa6ceff6544e49d9b0))
- Added `@lucidcms/durable-sqlite/platform` for platform-owned databases, database-first dispatch and revocable access to a single site environment. ([3eea14d](https://github.com/buildlucid/cms/commit/3eea14d7d9d509022e96d1e065bd2058a51c8a28))
- The platform can capture a database recovery bookmark while a site is suspended. ([3eea14d](https://github.com/buildlucid/cms/commit/3eea14d7d9d509022e96d1e065bd2058a51c8a28))

### Bug Fixes:

- Each migration now commits in its own transaction, so a long run no longer passes Lucid's 25 second transaction limit. ([14e744c](https://github.com/buildlucid/cms/commit/14e744c309e0f9166eb5863f9e39ff372ff72430))
- Fixed "An RPC result was not disposed properly" warnings during long `--remote` commands. ([14e744c](https://github.com/buildlucid/cms/commit/14e744c309e0f9166eb5863f9e39ff372ff72430))
- Fixed migrations failing with `SQLITE_AUTH` when the object also uses Cloudflare's key-value storage. ([3eea14d](https://github.com/buildlucid/cms/commit/3eea14d7d9d509022e96d1e065bd2058a51c8a28))

## v0.20.0-alpha.0

### Features:

- Added `durableSqlite` to run Lucid on a SQLite-backed Cloudflare Durable Object.
