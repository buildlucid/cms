# @lucidcms/seo

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

### Bug Fixes:

- Added an admin translation for the `seo:send-index-now` job. ([ac95d37](https://github.com/buildlucid/cms/commit/ac95d37d8b2ddd564bc0c848ab1b21aa7f24ecb6))

## v0.21.0-alpha.1

### Bug Fixes:

- Raised the `solid-js` and `@solidjs/web` peer dependencies to `^2.0.6`, to match the admin. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))

## v0.21.0-alpha.0

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.20.0-alpha.0

### Features:

- Register localized SEO bricks with live previews, editorial guidance and metadata validation.
- Added a sitemap of your published pages at `/sitemap.xml`, which `sitemap: false` turns off.
- Added a `/robots.txt` that points crawlers at the sitemap, which `robots: false` turns off.
- Added IndexNow with `indexNow`, which tells search engines which pages changed when you publish, or when a deploy succeeds.

### Breaking Changes:

- Renamed from `@lucidcms/plugin-seo` to `@lucidcms/seo`, and versions now match `@lucidcms/core`.
- Removed the `siteUrl` option. Previews now use your config's `siteUrl`.
