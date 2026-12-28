# @lucidcms/site

## v0.21.0-alpha.3

### Bug Fixes:

- With `cloudflare({ cache: true })`, visitors with cookies now use the pages stored in Workers Cache instead of waiting for a fresh render. ([639664b](https://github.com/buildlucid/cms/commit/639664b0e0dd1b8557180a69d6ee98898d7d99b0))
- Mentions now show in the headings `richTextHeadings` lists. ([3dce236](https://github.com/buildlucid/cms/commit/3dce236aeca5a8f55db10ccc981b5896d297b3b5))
- Raised the `hono` dependency to `^4.13.28`, for its security fixes. ([1b8f013](https://github.com/buildlucid/cms/commit/1b8f013d51a98cc9df062df6ff3f741a92fb6902))

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

### Features:

- Added `richTextHeadings`, which lists a rich text field's headings for a table of contents. Pass the list to `richText` as `headings` to give them matching IDs. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))

### Bug Fixes:

- A blank line before `redirect()` or `notFound()` no longer starts the response early with a 200, on pages without a layout. This comes from Kiln 1.11.0. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))
- The warning for calling `redirect()` or `notFound()` too late no longer blames `{% flush %}` when the page started for another reason. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))
- Raised the `solid-js` and `@solidjs/web` peer dependencies to `^2.0.6`, to match the admin. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))

## v0.21.0-alpha.0

### Features:

- Use `site/vite.config.ts` to add Vite plugins such as Tailwind CSS and configure site assets. ([701ba37](https://github.com/buildlucid/cms/commit/701ba3788d2e3ebea6d342e01bf6da74f601041f))
- Public ISR pages can use Workers Cache with `cacheControl = "public, s-maxage=60"`. Lucid requests a purge when content changes or you clear stored pages. ([4410dba](https://github.com/buildlucid/cms/commit/4410dba15401b231e6ac733da0ca6457945316d8))
- Cached Kiln sections and ISR pages now track document and media reads, including reads inside plugins. Call `noStore()` in a Site function to skip saving the section and its parents or the entire ISR page. ([4410dba](https://github.com/buildlucid/cms/commit/4410dba15401b231e6ac733da0ca6457945316d8))

### Breaking Changes:

- In `defineSiteFunction`, `tagCache` now returns a promise. Use `await tagCache("prices")` before reading custom data. ([4410dba](https://github.com/buildlucid/cms/commit/4410dba15401b231e6ac733da0ca6457945316d8))
- Previews are now read from the URL's `preview` parameter only, with no cookie, and same-site redirects keep it. ([6e4b11e](https://github.com/buildlucid/cms/commit/6e4b11e8c05ed76adaae4e19acf21cd4e069b570))

### Bug Fixes:

- ISR pages and cached fragments now expire on time even when a KV adapter rounds short lifetimes up to its minimum. ([4410dba](https://github.com/buildlucid/cms/commit/4410dba15401b231e6ac733da0ca6457945316d8))
- Cached sections no longer expose a visitor's query string through `render.state.query`. ([4410dba](https://github.com/buildlucid/cms/commit/4410dba15401b231e6ac733da0ca6457945316d8))

## v0.20.0-alpha.0

### Features:

- Renders your website from Kiln templates, with file routing, server, cached and static pages, and live preview.
