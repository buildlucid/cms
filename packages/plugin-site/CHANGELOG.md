# @lucidcms/site

## v0.21.0-alpha.0 (unreleased)

### Features:

- Use `site/vite.config.ts` to add Vite plugins such as Tailwind CSS and configure site assets.

### Breaking Changes:

- Previews are now read from the URL's `preview` parameter only, with no cookie, and same-site redirects keep it. ([6e4b11e](https://github.com/buildlucid/cms/commit/6e4b11e8c05ed76adaae4e19acf21cd4e069b570))

## v0.20.0-alpha.0

### Features:

- Renders your website from Kiln templates, with file routing, server, cached and static pages, and live preview.
