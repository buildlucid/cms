# @lucidcms/cloudflare

## v0.20.0-alpha.0

### Features:

- Set `persistState` and `inspectorPort` to run standalone Workers with separate local data and debugger ports.
- Adapters and plugins can bind SQLite-backed Durable Objects with `cloudflare:durable-object` in standalone and hosted Workers.
- Plugins add Worker event handlers as modules with `cloudflare:worker-handler` artifacts.
- Added the `cache` option, which serves public media from Workers Cache without running the Worker and purges it when media changes.
- Added the `email` binding, which declares a Send Email binding for Cloudflare Email Service.
- Plugins can declare queues the Worker only consumes with `consumers`, and each Lucid queue's batches go to its own handler.
- Run `lucidcms dev --tunnel` to share the dev server through a temporary public Cloudflare Quick Tunnel.
- The dev server now links to Local Explorer when it's available on localhost.

### Breaking Changes:

- Renamed from `@lucidcms/runtime-cloudflare` to `@lucidcms/cloudflare`, and versions now match `@lucidcms/core`.
- Removed the `caches` request variable. Use `globalThis.caches` instead.
- `queue` handler artifacts name the queue they handle with `queue`.
- Runs on Vite with `@cloudflare/vite-plugin` 2 and deploys with `cf deploy --prebuilt`, replacing Wrangler. Astro projects use `@astrojs/cloudflare` 15 with `withLucid` from `@lucidcms/cloudflare/config`.
- Removed the `d1` binding, the `wrangler` and `environment` options, and the KV and R2 preview options.
- Client addresses come only from `cf-connecting-ip`, no longer falling back to headers visitors can set.
- Renamed the `dev` option to `server`, and the KV binding's `id` to `namespaceId`.
- Renamed `CloudflareAdapterOptions`, `CloudflareAdapterOptionsFactory` and `CloudflareAdapterOptionsValue` to `CloudflareRuntimeOptions`, `CloudflareRuntimeOptionsFactory` and `CloudflareRuntimeOptionsValue`, and `CloudflareKVNamespaceBindingOptions` to `CloudflareKvNamespaceBindingOptions`. Removed `AdapterOptions` and `AdapterOptionsType`.
