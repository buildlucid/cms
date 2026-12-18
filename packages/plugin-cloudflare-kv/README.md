# Lucid CMS - Cloudflare KV

> The official Cloudflare KV Plugin

## Remote Commands

With `lucidcms dev --remote`, or a plugin command with `--remote`, a namespace without a `namespaceId`, such as one `cf deploy` created, is reached through the deployed Worker's private `LucidKvService` entrypoint, which the plugin exports. Only service bindings on the same account can reach it. A Worker bound to it can read and write any KV namespace the deployed Worker binds, by naming that binding, so only bind trusted Workers to it. Astro projects set the namespace ID and `dev: { remote: true }` on the binding in `cloudflare.config.ts` instead.
