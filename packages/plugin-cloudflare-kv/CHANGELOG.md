# @lucidcms/cloudflare-kv

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

### Bug Fixes:

- Requests no longer fail when Cloudflare KV refuses a write because the same key was written to less than a second before. Values with an expiration are skipped with a warning, and others are tried again. ([85a8707](https://github.com/buildlucid/cms/commit/85a87071f66e4545ea062b00274e98afc926e5d9))
- If Cloudflare KV keeps rate limiting a write, Lucid now logs a warning when the background retries run out. ([987e257](https://github.com/buildlucid/cms/commit/987e257e19a61c20511db11b43a73a6e1a0b7ac8))

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

### Features:

- Under `--remote`, a namespace without a `namespaceId` is now reached through the deployed Worker's private `LucidKvService` entrypoint. ([3ac2f83](https://github.com/buildlucid/cms/commit/3ac2f8337cd68679ab94955fca81ea88cff49335))

## v0.20.0-alpha.0

### Features:

- The binding now reaches the Cloudflare runtime as a `cloudflare:bindings` artifact.

### Breaking Changes:

- Renamed from `@lucidcms/plugin-cloudflare-kv` to `@lucidcms/cloudflare-kv`, and versions now match `@lucidcms/core`.
- Removed the `previewId` option, which Cloudflare's `cf` CLI has no equivalent for.
- Renamed `cloudflareKVPlugin()` to `cloudflareKv()`, the `id` option to `namespaceId`, and the `namespace` option to `prefix`.
