# @lucidcms/typesense

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

### Bug Fixes:

- Added admin translations for the `typesense:reconcile` and `typesense:sync` jobs. ([ac95d37](https://github.com/buildlucid/cms/commit/ac95d37d8b2ddd564bc0c848ab1b21aa7f24ecb6))

## v0.21.0-alpha.1

### Bug Fixes:

- Raised the `solid-js` and `@solidjs/web` peer dependencies to `^2.0.6`, to match the admin. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))

## v0.21.0-alpha.0

### Features:

- `typesense:reconcile` now wakes a sleeping job scheduler only when an index has a retry due. ([f91df7e](https://github.com/buildlucid/cms/commit/f91df7ef7ea0a5ec8afc4171772cdc8bd7fa2335))

## v0.20.0-alpha.0

### Features:

- Added `lucidcms typesense:rebuild` and `typesense:status` commands.
- Added a search index rebuild tile to System → Operations.
- Sync now backs off when Typesense can't be reached, through a new `typesense:reconcile` schedule that owns retries and failure notifications.

### Breaking Changes:

- Renamed from `@lucidcms/plugin-typesense` to `@lucidcms/typesense`, and versions now match `@lucidcms/core`.
- Media sources now index library media only, leaving out personal and system media.
- Collection sources now project filled content API documents instead of `refs`, with a new `depth` option.
- `toolkit.typesense.rebuild()` now requires an `actor`.
