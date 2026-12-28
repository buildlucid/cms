# @lucidcms/richtext

## v0.21.0-alpha.3

### Bug Fixes:

- Mentions now show in the headings `extractRichTextHeadings` lists, and variables show in plain text. ([3dce236](https://github.com/buildlucid/cms/commit/3dce236aeca5a8f55db10ccc981b5896d297b3b5))
- Updated the bundled `linkedom` to 0.18.15, for security fixes in the parsers it uses. ([1b8f013](https://github.com/buildlucid/cms/commit/1b8f013d51a98cc9df062df6ff3f741a92fb6902))

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

### Features:

- Added `extractRichTextHeadings`, which lists a field's headings with an ID for each. Pass the list to `generateHtml` as `headings` to add the IDs to the HTML. ([df6eeba](https://github.com/buildlucid/cms/commit/df6eeba04d6711be37ed85978688fa979814b0db))

## v0.21.0-alpha.0

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.20.0-alpha.0

### Features:

- Images with a dark mode variant now follow the visitor’s color scheme.
- Videos now list their playback sources, such as an HLS playlist, before the original file.
- Added `isAllowedLinkHref`, which checks a link URL against the rules the editor and renderer use.

### Breaking Changes:

- Renamed from `@lucidcms/rich-text` to `@lucidcms/richtext`, and versions now match `@lucidcms/core`.
- Renamed `generateHTML` and `generateJSON` to `generateHtml` and `generateJson`, the `RichTextJSON` type to `RichTextJson`, and the custom renderer's `defaultHTML` to `defaultHtml`.

### Bug Fixes:

- Fixed parsed HTML keeping links to script URLs, such as `javascript:`.
