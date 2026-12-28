# @lucidcms/s3

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.20.0-alpha.0

### Breaking Changes:

- Renamed from `@lucidcms/plugin-s3` to `@lucidcms/s3`, and versions now match `@lucidcms/core`.
- Adds its adapter to `media.storageAdapters`, and no longer renames files, as changing a media item's visibility no longer moves its file.
- Replaced `clientOptions` with `accessKeyId`, `secretAccessKey`, `sessionToken` and `region` options, and removed `service`, `cache`, `retries` and `initRetryMs`.

### Bug Fixes:

- Fixed missing files answering 500 instead of 404.
