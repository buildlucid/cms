# @lucidcms/client

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

### Breaking Changes:

- Removed `previewCookie`, `previewExitValue` and the stored preview helpers from `@lucidcms/client/contract`, as previews now live only in the URL. ([6e4b11e](https://github.com/buildlucid/cms/commit/6e4b11e8c05ed76adaae4e19acf21cd4e069b570))

## v0.20.0-alpha.0

### Features:

- Added a `version` option to `createClient`, which document reads use by default.
- Added `locale`, `fallbackLocale` and `depth` options to reads.
- Added `include: ["transcripts"]` to `media.getMultiple` for audio transcripts.
- Added `previewAttributes`, `recordPreviewTargets` and `getPreviewTarget` for marking fields, bricks and repeater items for visual editing.
- Added `client.routes.request()` for calling content API routes that plugins and projects add.

### Breaking Changes:

- Versions now match `@lucidcms/core`.
- Document responses now come with their references filled in, instead of `refs`.
- Document reads now take `filter`, `sort`, `include`, `page` and `perPage` beside `collectionKey` instead of under `query`.
- Filters now use `fields.<field>` and `bricks.<brick>.<field>` keys, accept plain values and can be a list of filters where any may match.
- `media.getMultiple` now takes `filter`, `sort`, `include`, `page` and `perPage` directly instead of under `query`.
- `documents.getSingle` now returns `null` when nothing matches, and list reads return `items` with their `pagination`. Results no longer have `meta`, `links` or `refs`.
- Collection types now come from one `Collections` registry, which Lucid's `build.clientTypes` option writes for you.
- Removed `createDocumentView`, `createDocumentViews` and `toolbarFromToolkit`.
- `setupPreview` now loads the builder's preview runtime from the CMS at its `baseUrl` option, and `morph: true` replaces `morphPage`.
- Removed `@lucidcms/client/toolbar`. Use `setupPreview()` from `@lucidcms/client/preview` to load the toolbar from the CMS.
- Removed the `MediaVideoThumbnail` type, as videos only have their poster.
- `media.resolveUrl()` now takes the media `id` instead of its storage `key`.
- Media is now typed as `PublicMedia` and `PublicMediaListItem`, without `folderId`, `isDeleted`, `isDeletedAt`, `deletedBy` or `delivery.adapter`.
- `locales.getAll()` returns `label` instead of `name`.
