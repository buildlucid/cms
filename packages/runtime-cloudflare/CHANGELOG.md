# @lucidcms/cloudflare

## v0.21.0-alpha.3

### Features:

- Managed Workers read the last content change from the dispatcher's `Lucid-Content-Change` header, so stored pages and cached sections update after content changes without clearing every stored response. ([639664b](https://github.com/buildlucid/cms/commit/639664b0e0dd1b8557180a69d6ee98898d7d99b0))

### Bug Fixes:

- Raised the `hono` dependency to `^4.13.28`, for its security fixes. ([1b8f013](https://github.com/buildlucid/cms/commit/1b8f013d51a98cc9df062df6ff3f741a92fb6902))

## v0.21.0-alpha.2

### Bug Fixes:

- The first `lucidcms migrate` or `lucidcms dev` after a clean install no longer fails. ([c045f79](https://github.com/buildlucid/cms/commit/c045f7935c6abebdf8e5c82e93b3de2a71d2cee3))
- The dev server no longer logs errors for a Worker's `.wasm` imports. ([346b751](https://github.com/buildlucid/cms/commit/346b7517dc5c5e2621e61010bbcb5e39e9bcd128))

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

### Features:

- `cache: true` now serves public media on Astro and public ISR pages that opt in through Site. ([b27899d](https://github.com/buildlucid/cms/commit/b27899dfeacf3e1f102c85e76200cb1880e1ef15), [4410dba](https://github.com/buildlucid/cms/commit/4410dba15401b231e6ac733da0ca6457945316d8))
- Cache purges now reach the serving Worker from scheduler alarms, agent runs and remote commands. ([b27899d](https://github.com/buildlucid/cms/commit/b27899dfeacf3e1f102c85e76200cb1880e1ef15))
- Astro projects using `withLucid` now support `--remote` for Lucid commands, including plugin commands that run locally with deployed bindings. ([b27899d](https://github.com/buildlucid/cms/commit/b27899dfeacf3e1f102c85e76200cb1880e1ef15))
- The job scheduler now runs from a `LucidScheduler` Durable Object's alarm, which sleeps until the next due work, so an idle site runs nothing. ([3ac2f83](https://github.com/buildlucid/cms/commit/3ac2f8337cd68679ab94955fca81ea88cff49335))
- Commands with `--remote` now run inside the deployed Worker, with its code, config and secrets, through a private `LucidTaskService` entrypoint. ([3ac2f83](https://github.com/buildlucid/cms/commit/3ac2f8337cd68679ab94955fca81ea88cff49335))
- Added `primaryWorker`, so a content Worker's writes wake the primary Worker's job scheduler. ([3ac2f83](https://github.com/buildlucid/cms/commit/3ac2f8337cd68679ab94955fca81ea88cff49335))
- Finished agent run objects now delete their storage. ([3ac2f83](https://github.com/buildlucid/cms/commit/3ac2f8337cd68679ab94955fca81ea88cff49335))
- Managed Workers can run private tasks and start their scheduler through dispatch. Scheduler and agent alarms defer work while the site is paused. ([3eea14d](https://github.com/buildlucid/cms/commit/3eea14d7d9d509022e96d1e065bd2058a51c8a28))

### Breaking Changes:

- Removed Lucid's cron trigger and `scheduled` handler. ([3ac2f83](https://github.com/buildlucid/cms/commit/3ac2f8337cd68679ab94955fca81ea88cff49335))
- Renamed the agent run Durable Object's export from `LucidAgentRuns` to `LucidAgentRun`. ([3ac2f83](https://github.com/buildlucid/cms/commit/3ac2f8337cd68679ab94955fca81ea88cff49335))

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
