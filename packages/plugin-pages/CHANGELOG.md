# @lucidcms/pages

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

### Bug Fixes:

- Added admin translations for the `pages:clear-path-history` and `pages:rebuild-paths` jobs. ([ac95d37](https://github.com/buildlucid/cms/commit/ac95d37d8b2ddd564bc0c848ab1b21aa7f24ecb6))

## v0.21.0-alpha.1

### Bug Fixes:

- Raised the `solid-js` and `@solidjs/web` peer dependencies to `^2.0.6`, to match the admin. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))

## v0.21.0-alpha.0

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.20.0-alpha.0

### Features:

- Added a page path rebuild tile to System → Operations.
- Added a `pages.afterPathsRebuild` hook event, so hooks and deploys can run after a path rebuild.
- Added redirects, which replace `@lucidcms/plugin-redirects`, and pages' old paths now redirect to their current ones. `redirects: false` turns them off.

### Breaking Changes:

- Renamed from `@lucidcms/plugin-pages` to `@lucidcms/pages`, and versions now match `@lucidcms/core`.
- Renamed the `fullSlug` field to `path`, and `toolkit.pages.getByFullSlug()` to `toolkit.pages.resolve()`.
- `toolkit.pages.resolve()` now returns the document as the content API does, and accepts `locale`, `fallbackLocale` and `depth`.
