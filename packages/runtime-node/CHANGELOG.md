# @lucidcms/node

## v0.21.0-alpha.3

### Bug Fixes:

- Raised the `hono` dependency to `^4.13.28`, for its security fixes. ([1b8f013](https://github.com/buildlucid/cms/commit/1b8f013d51a98cc9df062df6ff3f741a92fb6902))

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.20.0-alpha.0

### Breaking Changes:

- Renamed from `@lucidcms/runtime-node` to `@lucidcms/node`, and versions now match `@lucidcms/core`.
- Runs on Vite through `@lucidcms/core/vite`, with builds writing a Node server whose packages load from `node_modules`. Removed the `./runtime` export.
- Hosted Lucid, such as in Astro, uses the client address its host passes instead of trusting `X-Forwarded-For`.
- Renamed `NodeAdapterOptions`, `NodeAdapterOptionsFactory` and `NodeAdapterOptionsValue` to `NodeRuntimeOptions`, `NodeRuntimeOptionsFactory` and `NodeRuntimeOptionsValue`, and removed `AdapterOptionsType`.

### Bug Fixes:

- Fixed scheduled jobs ignoring `url`.
- Public files other than built assets now send `Cache-Control: no-cache`, so browsers check them for changes.
