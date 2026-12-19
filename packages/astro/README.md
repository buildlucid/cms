# Lucid CMS - Astro

The official Astro integration for Lucid CMS.

## Setup

Add the integration to `astro.config.*`, with the Astro adapter for your Lucid runtime:

```js
import node from "@astrojs/node";
import lucidCms from "@lucidcms/astro";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  integrations: [lucidCms()],
});
```

Lucid needs nothing Astro-specific in `lucid.config.*`: Lucid's CLI finds this package in your dependencies. Set its `url` to the address Astro serves, such as `http://localhost:4321` while developing. Run the project with `astro dev`, `astro build` and `astro preview`, which `lucidcms dev`, `build` and `preview` point you to. Lucid's other commands, such as `lucidcms migrate` and `lucidcms seed`, run through Astro's Vite config, so they use the same adapter, options and bindings as `astro dev`.

On Cloudflare, wrap the Worker in `cloudflare.config.ts` with `withLucid`. After deploying, run `lucidcms migrate --remote` to migrate the deployed database. See [Cloudflare commands](../runtime-cloudflare/README.md#commands) for other uses of `--remote`. `astro dev` keeps its usual bindings.

## Caching

On Cloudflare, set `runtime: cloudflare({ cache: true })` in `lucid.config.ts` to cache [public media](../runtime-cloudflare/README.md#media-caching).

To invalidate public pages when their documents or media change, configure [Astro route caching](https://docs.astro.build/en/guides/caching/#cloudflare) and use `lucidCms({ cache: { autoInvalidate: true } })` in your Astro config.

Only set `maxAge` on pages that every visitor can see.

## Toolkit

```ts
import getToolkit from "@lucidcms/astro/toolkit";

const toolkit = await getToolkit(Astro);
```
