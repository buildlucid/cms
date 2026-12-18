# @lucidcms/durable-sqlite

## v0.21.0-alpha.0 (unreleased)

### Features:

- Added the `locationHint` and `jurisdiction` options, for choosing where a new database lives. ([14e744c](https://github.com/buildlucid/cms/commit/14e744c309e0f9166eb5863f9e39ff372ff72430))
- `durableSqlite` now also takes a callback that reads its options from env. ([517daee](https://github.com/buildlucid/cms/commit/517daeefea97c64f7aa22c2d2139e1a543383159))
- Reports the database's size against Cloudflare's limit to diagnostics, and writes a full database refuses fail with the `storage-full` `databaseCode`. ([ba93541](https://github.com/buildlucid/cms/commit/ba93541330210f64fde5c4aa6ceff6544e49d9b0))

### Bug Fixes:

- Each migration now commits in its own transaction, so a long run no longer passes Lucid's 25 second transaction limit. ([14e744c](https://github.com/buildlucid/cms/commit/14e744c309e0f9166eb5863f9e39ff372ff72430))
- Fixed "An RPC result was not disposed properly" warnings during long `--remote` commands. ([14e744c](https://github.com/buildlucid/cms/commit/14e744c309e0f9166eb5863f9e39ff372ff72430))

## v0.20.0-alpha.0

### Features:

- Added `durableSqlite` to run Lucid on a SQLite-backed Cloudflare Durable Object.
