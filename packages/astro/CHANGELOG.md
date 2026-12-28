# @lucidcms/astro

## v0.21.0-alpha.3

### Bug Fixes:

- Responses kept out of the cache now set `no-store` on every CDN's cache header, not only Cloudflare's. ([639664b](https://github.com/buildlucid/cms/commit/639664b0e0dd1b8557180a69d6ee98898d7d99b0))

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

### Features:

- The Cloudflare runtime can cache Lucid's public media. Astro route cache rules leave Lucid endpoints, previews and private responses alone. ([b27899d](https://github.com/buildlucid/cms/commit/b27899dfeacf3e1f102c85e76200cb1880e1ef15))
- Astro projects on Cloudflare can run `lucidcms migrate --remote` and other Lucid commands against the deployed Worker. ([b27899d](https://github.com/buildlucid/cms/commit/b27899dfeacf3e1f102c85e76200cb1880e1ef15))
- Set `cache.autoInvalidate` to `true` in `lucidCms()` to purge cached Astro pages on Cloudflare when the documents or media they read change. ([3dff6e4](https://github.com/buildlucid/cms/commit/3dff6e40ccd8ae03c8d22ced627f8db0543fe158))

### Breaking Changes:

- `getPreview` no longer takes `cookies`, as previews now live only in the URL. ([6e4b11e](https://github.com/buildlucid/cms/commit/6e4b11e8c05ed76adaae4e19acf21cd4e069b570))

## v0.20.0-alpha.0

### Features:

- Passes Astro's `clientAddress` to Lucid for rate limits and login records.

### Breaking Changes:

- Versions now match `@lucidcms/core`.
- Rebuilt on `lucid()` from `@lucidcms/core/vite`, so Lucid runs in Astro's server environment, including workerd on Cloudflare, and projects no longer get generated files in `.lucid/astro`.
- Runtime bridges return Vite settings from `vite`, replacing `prepare` and `teardown`.
