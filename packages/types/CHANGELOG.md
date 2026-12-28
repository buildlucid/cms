# @lucidcms/types

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

### Features:

- Added `managed` to `ConnectionStatus`, for whether a key in the project's config makes the connection. ([d8f87ba](https://github.com/buildlucid/cms/commit/d8f87ba35cd5ea8e0488276303bc037393fde4d6))
- Added `ai.eligible` to `ConnectionStatus` so clients can check AI access separately from the credit balance. ([ac95d37](https://github.com/buildlucid/cms/commit/ac95d37d8b2ddd564bc0c848ab1b21aa7f24ecb6))

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.20.0-alpha.0

### Breaking Changes:

- Versions now match `@lucidcms/core`.
- Removed video `thumbnail` and `MediaVideoThumbnail`. Settings now list every storage adapter's key in `mediaStorage`, and the CDN's in `cdn`.
- Renamed `PreviewSessionURLResponse` and `RichTextJSON` to `PreviewSessionUrlResponse` and `RichTextJson`.
- `PublicErrorData` no longer has `type`, and its `code` is now the `ErrorCode` union.
