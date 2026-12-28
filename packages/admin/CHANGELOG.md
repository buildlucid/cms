# @lucidcms/admin

## v0.21.0-alpha.3

### Bug Fixes:

- The AI usage and Translations pages stay open when AI features are hidden or Lucid is disconnected, so you can still see past usage and translations. ([6308f11](https://github.com/buildlucid/cms/commit/6308f117e61708c86038da32ca2e79a4db8d1755))
- Raised the `dompurify` dependency to `^3.5.2`, for its security fixes. ([1b8f013](https://github.com/buildlucid/cms/commit/1b8f013d51a98cc9df062df6ff3f741a92fb6902))

## v0.21.0-alpha.2

### Features:

- The Lucid card on System → Operations now shows when a key in `lucid.config` makes the connection. ([d8f87ba](https://github.com/buildlucid/cms/commit/d8f87ba35cd5ea8e0488276303bc037393fde4d6))
- The Lucid card hides Reconnect, Disconnect and Reset when a config key manages the connection. ([df3f6cb](https://github.com/buildlucid/cms/commit/df3f6cb549499cf61a9158615b54f6b38d1192c8))

### Bug Fixes:

- The Lucid card no longer lists Reconnect and Disconnect while the CMS isn't connected, where choosing them said you didn't have permission. ([2bb1533](https://github.com/buildlucid/cms/commit/2bb15335aa52b90645f6092e98d3942465d33cfe))
- The media library uploads three files at a time and reads image details from smaller copies to speed up bulk uploads. ([987e257](https://github.com/buildlucid/cms/commit/987e257e19a61c20511db11b43a73a6e1a0b7ac8))
- Having the admin open in two tabs no longer signs you out when your session renews. ([987e257](https://github.com/buildlucid/cms/commit/987e257e19a61c20511db11b43a73a6e1a0b7ac8))
- Moving between items in `Menu` now closes the previous submenu. ([ac95d37](https://github.com/buildlucid/cms/commit/ac95d37d8b2ddd564bc0c848ab1b21aa7f24ecb6))
- Loading rows in `Table` now use the configured column widths. ([ac95d37](https://github.com/buildlucid/cms/commit/ac95d37d8b2ddd564bc0c848ab1b21aa7f24ecb6))
- Retry actions in `StateNote` stay at the top right when an error wraps onto multiple lines. ([ac95d37](https://github.com/buildlucid/cms/commit/ac95d37d8b2ddd564bc0c848ab1b21aa7f24ecb6))

## v0.21.0-alpha.1

### Bug Fixes:

- Updated Solid to 2.0.6. This fixes saving documents with bricks and chatting with agents on new installs, which already get a newer Solid. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))
- Solid no longer lets `onCleanup` set state. In extensions, return the cleanup from an effect or `onSettled` instead. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))

## v0.21.0-alpha.0

### Bug Fixes:

- Slots and routes from plugins installed from npm now load in development, instead of showing an error. ([81aa678](https://github.com/buildlucid/cms/commit/81aa6789fb10d8359aba9408413ed455329848da))

## v0.20.0-alpha.0

- Added `createAdminVite` to `@lucidcms/admin/build`, which embeds the admin in a host's Vite app, and `buildAdmin` now builds with it. Removed `createAdminDevServer` and the build cache.
- Added the `captcha.widget` slot for captcha plugins' widgets on public forms.
- Added the `maintenance.action` slot and `MaintenanceTile` component for plugin maintenance actions on System → Operations.
- Added the `document.sidebar` slot and `DocumentSidebarSection` component for plugin sections in the document sidebar, placed before or after the built-in ones.
- Added the `document.preview` slot, which replaces the document preview, with a `PreviewFrame` component and `useDocumentPreview` hook for building your own on the live page.
- Added the `document.previewToolbar` slot for plugin items in the preview toolbar, placed before or after the built-in ones.
- `useDocumentEditor()` now returns the document's bricks.
- Slots no longer hide while queries they read are loading, so they can show their own placeholders, and the document editor loads its slots' code with its own so fields don't shift.
- Added a `Skeleton` component, which replaces `LoadingState`, and loading buttons now pulse instead of showing a spinner.
- Added `StateNote` and `CardState` components and an `appearance` option on `QueryBoundary` for empty and error states inside cards.
- Added `InfoRow.Item` for cards of divided rows, plus `aside` and `padding` options on `InfoRow`.
- Media previews now play HLS video, and media still being processed refreshes until it's ready.
- The admin now serves the preview toolbar at `/admin/toolbar.js`. Sites load it through `setupPreview()` from `@lucidcms/client/preview`.
- The admin now serves the builder's preview script at `/admin/preview.js`, and draws the preview's edit controls itself.
- Added an `action` option to `toast`.
- Added a `useSiteUrl` hook, which returns your website's address.
- Added `useQuery` and `useMutation` hooks, which read TanStack Query as plain values rather than through Solid 2's async reads. Use them in admin extensions in place of `@tanstack/solid-query`'s own.
- Added a `checkbox` item type to `ActionMenu`.
- `Tabs` and `Drawer.Tabs` now scroll in one row, with fades and arrows, instead of wrapping or switching to a select when they don't fit.
- Added `variant="underline"` and an item `invalid` option to `Tabs.Root`, which now types `onChange` with its tab values, and arrow keys now move between its tabs.
- `Alert` blocks are now tinted callouts with a plain icon, and its `pill` appearance is now `floating`.
- Table rows are now 48px tall, so cells with two lines of text fit without growing the row.
- Renamed the `Permissions` constants `EmailRead`, `EmailSend` and `EmailDelete` to `EmailsRead`, `EmailsSend` and `EmailsDelete`, `AiImageGenerate` to `AiGenerateImages` and `AiAltGenerate` to `AiGenerateAltText`.
- Renamed the `common.average.colour`, `common.status.cancelled` and `common.cancelled.at` translation keys to `common.average.color`, `common.status.canceled` and `common.canceled.at`.

## v0.19.0-alpha.0

- Added admin extensions for custom routes, slots, scripts and stylesheets, with public components, hooks and services.
- Bumped `@lucidcms/rich-text` to `1.2.0`.
- Bumped `@lucidcms/types` to `0.6.0`.
