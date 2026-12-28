# Lucid CMS - Site Plugin

> The official Site plugin for Lucid

> **Experimental:** this package is new and may have breaking changes in any release, including minor ones. Check the changelog before you upgrade.

## Caching public pages

Site renders each request by default. With a KV adapter, use `isr` to reuse a public page until its documents or media change.

```twig
{% export mode = "isr" %}
{% export cacheControl = "public, s-maxage=60" %}
```

For SSR, wrap a section in `{% cache "menu" %}…{% endcache %}`. Site tracks document, media and user reads inside it, including reads by plugins.

In a Site function, use `await tagCache("prices")` before reading custom data or `noStore()` to skip caching. Personalized SSR pages also need a private `cacheControl` policy.

On Cloudflare, enable `cloudflare({ cache: true })` to serve eligible pages from [Workers Cache](../runtime-cloudflare/README.md#media-caching).

On pages using Workers Cache, requests with an authorisation header or a query string render fresh. Site returns `private, no-store` and renders islands inline. Visitors with cookies share the stored page. Pages using KV alone keep their existing cache behaviour.

## Linking to headings

Use `richTextHeadings` to list a rich text field's headings, and pass the list to `richText` to give them matching IDs.

```twig
{% set headings = richTextHeadings(body) %}

{% for heading in headings %}
	<a href="#{{ heading.id }}">{{ heading.text }}</a>
{% endfor %}

{{ richText(body, { headings }) }}
```

To cover several fields or change levels, call `extractRichTextHeadings` from `@lucidcms/richtext` in your own Site function.

## Site assets

Use `{{ vite("styles/site.css", "scripts/site.ts") }}` in a Kiln template to load CSS and scripts. Write each path relative to the site directory. Lucid serves these files in development and builds them with hashed names for both `lucidcms build` and `lucidcms site:build`.

To add Tailwind CSS, run `npm install -D tailwindcss @tailwindcss/vite` and create `site/vite.config.ts`.

```ts
import type { SiteViteConfig } from "@lucidcms/site";
import tailwindcss from "@tailwindcss/vite";

export default {
  plugins: [tailwindcss()],
} satisfies SiteViteConfig;
```

In `site/styles/site.css`, set the source directory so Tailwind finds classes in your Kiln templates.

```css
@import "tailwindcss" source("../");
```

Lucid looks for Vite's standard config filenames inside the configured site directory. You can also export a function that receives Vite's command and mode. Editing the config or its local imports restarts `lucidcms dev`.

The config accepts `plugins`, `resolve.alias`, `css.preprocessorOptions`, `assetsInclude` and `define`. Lucid limits plugin transforms to client files in the site directory. Vite settings and global plugin hooks can also affect the admin and server, which share the same Vite app. Lucid manages the project root, server, build inputs and output directories.
