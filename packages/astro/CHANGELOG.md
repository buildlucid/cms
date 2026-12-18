# @lucidcms/astro

## v0.21.0-alpha.0 (unreleased)

### Breaking Changes:

- `getPreview` no longer takes `cookies`, as previews now live only in the URL. ([6e4b11e](https://github.com/buildlucid/cms/commit/6e4b11e8c05ed76adaae4e19acf21cd4e069b570))

## v0.20.0-alpha.0

### Features:

- Passes Astro's `clientAddress` to Lucid for rate limits and login records.

### Breaking Changes:

- Versions now match `@lucidcms/core`.
- Rebuilt on `lucid()` from `@lucidcms/core/vite`, so Lucid runs in Astro's server environment, including workerd on Cloudflare, and projects no longer get generated files in `.lucid/astro`.
- Runtime bridges return Vite settings from `vite`, replacing `prepare` and `teardown`.
