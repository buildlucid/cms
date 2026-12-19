# Lucid CMS - Cloudflare Runtime

> The official Cloudflare runtime for Lucid CMS

The Lucid CMS Cloudflare Workers runtime allows you to deploy your CMS to Cloudflare's edge computing platform. This is ideal for globally distributed applications that need low latency and high performance.

Using this runtime is by far the simplest way to deploy Lucid CMS.

## One-click Deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/buildlucid/cms/tree/master/templates/cloudflare-deploy)

Use the Cloudflare deploy template to deploy a Lucid CMS Worker with Durable SQLite, KV, R2, Images, and the Pages plugin.

## Installation

```bash
npm install @lucidcms/cloudflare
```

## Setup

Use the Cloudflare runtime in your `lucid.config.ts` file.

```typescript
import { cloudflare } from "@lucidcms/cloudflare";
import { defineConfig } from "@lucidcms/core";
import { libsql } from "@lucidcms/libsql";

export default defineConfig({
  runtime: cloudflare,
  db: libsql,
  config: () => ({
    url: "https://cms.example.com",
    // ...other config
  }),
});
```

### Configuration

The `cloudflare` function accepts a single parameter, `options`, which is either an optional object or a callback that receives Lucid's resolved env object.

| Property        | Type                                                                           | Description                                                                                                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inspectorPort` | `number` or `false`                                                            | Choose the local Worker debugger port or disable the debugger with `false`                                                                                                                                                            |
| `server`        | `{ port?: number; hostname?: string }`                                         | Listen options for `lucidcms dev` and `lucidcms preview`. A deployed Worker ignores them                                                                                                                                              |
| `persistState`  | `boolean` or `{ path: string }`                                                | Where standalone commands, dev and preview store local binding data. Defaults to `.cloudflare/state`. Set to `false` to discard state on exit                                                                                         |
| `bindings`      | `object`                                                                       | Explicit Cloudflare bindings to generate or override. Passing `true` for a binding uses Lucid's default binding name                                                                                                                  |
| `cache`         | `boolean`                                                                      | Serves public media and eligible Site pages from [Workers Cache](#media-caching)                                                                                                                                                      |
| `primaryWorker` | `string`                                                                       | The primary Worker's name, for a content Worker. Its deployed writes, and its writes under `--remote`, then wake the primary Worker's [job scheduler](#job-scheduler). A primary Worker ignores it                                    |
| `worker`        | `{ name?: string; compatibilityDate?: string; compatibilityFlags?: string[] }` | The Worker's name, compatibility date and flags. The name defaults to the package name and the compatibility date to Lucid's tested `2026-12-08`. With a `cloudflare.config.ts`, its own name and compatibility date are used instead |

```typescript
export default defineConfig({
  runtime: cloudflare((env) => ({
    server: {
      port: Number(env.PORT ?? 6543),
    },
  })),
  db: libsql,
  config: () => ({
    url: "https://cms.example.com",
    // ...other config
  }),
});
```

## Development, Builds and Deploys

Lucid runs on Vite. The runtime's Vite integration uses the [Cloudflare Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/), so `lucidcms dev` runs Lucid's Worker in workerd with local bindings. Local state, such as KV and R2 data, lives in `.cloudflare/state`, and the dev server links to Cloudflare's Local Explorer for browsing it.

To open the dev server on another device, such as a phone, run `lucidcms dev --tunnel`. Anyone with its public Quick Tunnel URL can reach it for an hour, or longer if you press `a` and Enter. Links built from your config's `url`, such as media URLs, still point at `url`, and agent chats don't stream, as Quick Tunnels don't support server-sent events.

`lucidcms build` writes the Worker and the admin to `.cloudflare/output`. Deploy that output with Cloudflare's [`cf` CLI](https://developers.cloudflare.com/cf/):

```bash
lucidcms build && cf deploy --prebuilt
```

With `observability` enabled in `cloudflare.config.ts`, the build emits the Worker's source maps and `cf deploy` uploads them, so deployed errors point at your source.

Use `lucidcms dev` and `lucidcms build` rather than `cf dev` and `cf build`. `cf` doesn't recognize Lucid projects, so it would run Vite without Lucid.

Lucid passes its Worker, bindings, queue triggers, the [agent run](#agent-runs) and [job scheduler](#job-scheduler) Durable Objects, the private `LucidTaskService` and `LucidSchedulerService` entrypoints through which `--remote` runs [commands](#commands) and wakes the job scheduler, and the variables from your `env` schema to the plugin. Add a `cloudflare.config.ts` only for settings Lucid doesn't manage, such as a Hyperdrive binding.

## Database

For SQLite in a Durable Object, use [`@lucidcms/durable-sqlite`](../db-durable-sqlite/README.md). The adapter declares its own namespace and a private Worker service for remote commands.

For Postgres, declare [Hyperdrive](https://developers.cloudflare.com/hyperdrive/) in `cloudflare.config.ts`:

```typescript
// cloudflare.config.ts
import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "my-lucid-site",
    env: {
      LUCID_DB: bindings.hyperdrive({
        id: "HYPERDRIVE_ID",
        dev: {
          connectionString: "postgres://postgres:postgres@localhost:5432/lucid",
        },
      }),
    },
  },
});
```

```typescript
import { cloudflare } from "@lucidcms/cloudflare";
// lucid.config.ts
import { defineConfig } from "@lucidcms/core";
import { postgres } from "@lucidcms/postgres";
import z from "zod";

export const env = z.object({
  LUCID_DB: z.object({ connectionString: z.string() }),
});

export default defineConfig({
  runtime: cloudflare,
  db: postgres((env) => ({ url: env.LUCID_DB.connectionString })),
  config: () => ({
    url: "https://cms.example.com",
    // ...other config
  }),
});
```

Commands connect through the binding's local connection string. With `--remote`, `lucidcms migrate` runs in the deployed Worker, which reaches production through its Hyperdrive config. To migrate another database from your machine, set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_LUCID_DB` for that command:

```bash
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_LUCID_DB="postgres://..." lucidcms migrate --yes
```

`--yes` accepts warning-level work such as core or plugin migrations. Destructive collection changes still fail unless you deliberately rerun with `--allow-destructive`, which also implies `--yes`.

## Commands

Commands such as `migrate`, `sync`, `seed` and plugin commands such as `site:build` run inside the Worker through a short-lived dev server. They use the same bindings and local state as `lucidcms dev`, and can run while it does.

With `--remote`, built-in commands run in the deployed Worker instead, with its code, config, secrets and resources. Your terminal answers the command's prompts and prints its output. Your machine needs Cloudflare credentials, such as `CLOUDFLARE_API_TOKEN` in CI. It also needs the environment variables your config reads, though their values don't have to match the deployed ones. Deploy first, as the command stops if the deployed Worker runs another Lucid version. Each command runs in one invocation of the Worker, so Cloudflare's per-invocation limits apply, such as CPU time and subrequests. A very large seed may need the Worker's `limits` raised in `cloudflare.config.ts`.

```bash
lucidcms migrate --remote
```

Plugin commands work with local files, so they always run locally. With `--remote`, they and `lucidcms dev` connect to the deployed resources behind Lucid's bindings, such as KV, R2 and a Durable SQLite database. `lucidcms dev --remote` only warns about the deployed database's pending migrations. A KV namespace without an ID is reached through the deployed Worker, so deploy first.

In Astro projects, commands use the same Vite config, Cloudflare adapter options (including `persistState`) and bindings as `astro dev`. Use `withLucid` on the primary Worker to run `lucidcms migrate --remote` and other commands as above. Lucid connects the deployed bindings for that command only. Leave the Astro Cloudflare adapter's `remoteBindings` enabled (the default). Lucid checks that its private task service reaches a deployment before running a remote command. Keep using `astro dev` for local development.

## Astro

Astro's Cloudflare adapter reads its Worker from `cloudflare.config.ts` alone. Wrap the Worker in `withLucid`, which adds Lucid's Worker entry around Astro's, its queue triggers, the [agent run](#agent-runs) and [job scheduler](#job-scheduler) Durable Objects, and the bindings and secrets Lucid's adapters and plugins declare:

```typescript
// cloudflare.config.ts
import { withLucid } from "@lucidcms/cloudflare/config";
import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: withLucid({
    name: "my-site",
    compatibilityDate: "2026-12-08",
    env: {
      LUCID_DB: bindings.hyperdrive({ id: "HYPERDRIVE_ID" }),
    },
  }),
});
```

Lucid's Worker entry runs Astro's Worker alongside plugins' event handlers, such as the queue consumer, and exports Lucid's Durable Objects. The Worker's own settings, bindings, `scheduled` handler and cron triggers come first. If you use a custom Worker, such as one adding its own `queue` handler, name its module in `entrypoint` and Lucid wraps that instead. Deploy with `cf deploy`, which builds the project with `astro build`.

## Bindings

Cloudflare-aware Lucid packages can ask the runtime to generate their bindings. For example, `cloudflareKv()`, `cloudflareR2()`, `cloudflareQueues()`, `cloudflareImages()`, and `cloudflareEmail()` generate the matching KV, R2, Queue, Images, and Send Email bindings with Lucid's convention names. Plugins can also declare queues the Worker only consumes, such as Cloudflare Email's delivery events, and each queue's batches go to its plugin's handler. Pass binding/resource details to the plugin or adapter that owns the feature:

```typescript
import { cloudflare } from "@lucidcms/cloudflare";
import { cloudflareR2 } from "@lucidcms/cloudflare-r2";
import { defineConfig } from "@lucidcms/core";
import { libsql } from "@lucidcms/libsql";

export default defineConfig({
  runtime: cloudflare,
  db: libsql,
  config: () => ({
    url: "https://cms.example.com",
    plugins: [
      cloudflareR2({
        bucketName: "lucid-media",
      }),
    ],
  }),
});
```

Use `bindings` when you want the runtime to force or override generated binding details:

```typescript
export default defineConfig({
  runtime: cloudflare({
    bindings: {
      images: true,
      kv: true,
      r2: {
        binding: "MEDIA",
        bucketName: "lucid-media",
      },
    },
  }),
  db: libsql,
  config: () => ({
    url: "https://cms.example.com",
    // ...other config
  }),
});
```

Under `--remote`, a KV binding without a namespace ID reaches the namespace through a private entrypoint on the deployed Worker, which only trusted Workers should bind, as [Cloudflare KV](../plugin-cloudflare-kv/README.md) explains.

## Agent Runs

Agent runs execute in a Durable Object, one per run, rather than in the request or job that starts them. A run keeps going when the person who started it closes the chat, and everyone watching it streams its live events from the object. An alarm runs each part of a long run, and Cloudflare retries it if it fails. When no part is left to run, the object deletes its storage, so a finished run isn't billed for storage.

Lucid exports the object from its Worker entry as `LucidAgentRun`, with SQLite storage, and binds it as `LUCID_AGENT_RUNS`. It's declared even when you have no agents, so removing them later never needs a `deleted` export. If `cloudflare.config.ts` declares the binding or the export itself, Lucid leaves that one as it is.

## Job Scheduler

Lucid's job scheduler runs from a Durable Object's alarm, not a cron trigger. After each tick it sleeps until its next timed work, such as a schedule's next run or a delayed job, and ticks at least once a day. Writes wake it for the next minute, so new work starts as soon as it would with a cron trigger. After a deploy, it plans again within a minute of the Worker's first request.

The primary Worker's writes wake it, including those from queue consumers, Durable Objects and commands run with `--remote`. A content Worker's writes wake it only with `primaryWorker` set, once deployed or under `--remote`, so deploy the primary Worker first. Locally without `--remote`, a content Worker's writes don't wake a scheduler.

Under `--remote`, writes from `lucidcms dev` and plugin commands, which run locally, wake the deployed scheduler through the deployed Worker's private `LucidSchedulerService` entrypoint, which can only wake it. Deploy the Worker first, as the entrypoint has to exist. Without `--remote`, commands' writes don't wake the local scheduler, which `lucidcms dev` runs, so timed work they add starts after the dev server's next write or tick.

Local workerd fires alarms too, so jobs run during `lucidcms dev` and `lucidcms preview`. Other commands and `lucidcms dev --remote` never tick it. Lucid exports the object as `LucidScheduler`, with SQLite storage, and binds it as `LUCID_SCHEDULER`, or binds the entrypoint there under `--remote`. Content Workers export neither.

## Media Storage

Due to the nature of Cloudflare Workers, they don't support file system operations. Because of this, you'll want to avoid the [LocalStorage](https://lucidjs.build/en/cms/docs/plugins/localstorage) plugin. For Cloudflare R2 bindings, we recommend the [Cloudflare R2](https://github.com/buildlucid/cms/tree/master/packages/plugin-cloudflare-r2) plugin. For other object stores, the [S3](https://lucidjs.build/en/cms/docs/plugins/s3) plugin remains the generic option.

```typescript
import { cloudflare } from "@lucidcms/cloudflare";
import { cloudflareR2 } from "@lucidcms/cloudflare-r2";
import { defineConfig } from "@lucidcms/core";
import { libsql } from "@lucidcms/libsql";

export default defineConfig({
  runtime: cloudflare,
  db: libsql,
  config: () => ({
    url: "https://cms.example.com",
    plugins: [
      cloudflareR2({
        bucketName: "lucid-media",
      }),
    ],
  }),
});
```

## Media Streaming

Media is streamed through Lucid's `cdn` endpoint, including preset-driven image processing and fallback images. Sharp cannot run inside a deployed Worker, so use the first-party [Cloudflare Images plugin](https://github.com/buildlucid/cms/tree/master/packages/plugin-cloudflare-images) for on-demand processing:

```typescript
import { cloudflareImages } from "@lucidcms/cloudflare-images";

export default defineConfig({
  runtime: cloudflare,
  db: libsql,
  config: () => ({
    url: "https://cms.example.com",
    plugins: [cloudflareImages()],
  }),
});
```

### Media Caching

Set `cache: true` on the primary Worker, standalone or with Astro. Lucid enables [Workers Cache](https://developers.cloudflare.com/workers/cache/) and marks eligible public files and images for five minutes. Hits skip the Worker. Private and binned media, admin routes and API responses stay out of the cache.

```typescript
export default defineConfig({
  runtime: cloudflare({ cache: true }),
  // ...
});
```

Use this option to enable caching. Enabling it directly in `cloudflare.config.ts` can expose responses without a cache policy to [Cloudflare's default lifetimes](https://developers.cloudflare.com/workers/cache/configuration/). Caching only runs once deployed. Each deploy starts with an empty cache unless you set `cache.crossVersionCache`. Content Workers do not support this option.

- **Astro** controls caching on its own pages. Enable [automatic invalidation](../astro/README.md#caching) to purge public pages when their Lucid content changes. Enabling Workers Cache alone keeps those pages uncached.
- **Site** can opt public ISR pages into Workers Cache with [a shared lifetime](../plugin-site/README.md#caching-public-pages). Other pages keep their existing rendering and KV behaviour.

Lucid purges changed content after commit. Writes from queue consumers, scheduler alarms, agent runs and remote commands reach the default Worker through its private `lucidPurgeCache` RPC method. Local commands using deployed resources reach it through the `LUCID_WORKERS_CACHE` service binding. Only bind trusted Workers to this entrypoint.

Lucid repeats the purge after ten seconds to catch in-flight responses. Site renders that take ten seconds or more cannot populate Workers Cache. Local previews without the purge API use KV for ISR. [Cloudflare's purge limits](https://developers.cloudflare.com/workers/cache/purge/#rate-limits) apply. If both attempts fail, a previously public file or page can remain available until its cache lifetime ends, even after you make it private.

## Sending Emails

For sending emails in Cloudflare Workers, the best first-party solution we have currently is to use our [Resend](https://lucidjs.build/en/cms/docs/plugins/resend) plugin. If you'd like to use a different email service, you'll need to implement your own email sending logic. You can find out more information on how to do this on the [Configuring Lucid CMS](https://lucidjs.build/en/cms/docs/configuration/configuring-lucid-cms) page.
