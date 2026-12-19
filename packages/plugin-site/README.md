# Lucid CMS - Site Plugin

> The official Site plugin for Lucid

> **Experimental:** this package is new and may have breaking changes in any release, including minor ones. Check the changelog before you upgrade.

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
