# Lucid CMS Cloudflare

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/buildlucid/cms/tree/master/templates/cloudflare-deploy)

Lucid CMS starter for Cloudflare Workers with Durable SQLite, KV, R2, Images, and the Pages plugin.

## Commands

| Command                    | Action                                          |
| :------------------------- | :---------------------------------------------- |
| `npm run dev`              | Start Lucid development mode                    |
| `npm run preview`          | Preview the built Lucid worker locally          |
| `npm run build`            | Build the Lucid worker                          |
| `npm run deploy`           | Build the Lucid worker and deploy it with `cf`  |
| `npm run typegen`          | Generate Lucid type files                       |
| `npm run sync`             | Sync Lucid config changes                       |
| `npm run migrate`          | Run pending database migrations                 |
| `npm run migrate:rollback` | Roll back the last migration batch              |
| `npm run migrate:reset`    | Drop all database tables                        |
| `npm run migrate:fresh`    | Reset the database and run all migrations again |

## Database

Lucid stores content in a SQLite-backed Durable Object. The `durableSqlite` adapter adds the `LUCID_DB` binding automatically.

The deployed database stays where its first request came from, which can be anywhere, and a distant one adds a round trip to every query. Before the first deploy, set its region with `locationHint`, as the comment in `lucid.config.ts` shows.

Run `npm run migrate` before starting local development. The deployed Worker has a separate database, which it migrates with the code you deployed. Deploy first, then run this command from your project directory:

```bash
npm run migrate -- --remote
```

## First Account

Lucid creates the first account from a setup link, which lasts 24 hours. `npm run dev` prints one while no account exists, and so does `npm run migrate` in a terminal. To get a new link for the deployed Worker, run:

```bash
npx lucidcms users:setup-link --remote
```

The deployed Worker creates the link from its own `LUCID_CMS_URL`, so make sure that is the Worker's public address.
