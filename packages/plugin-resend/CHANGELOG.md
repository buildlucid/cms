# @lucidcms/resend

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

- Renamed from `@lucidcms/plugin-resend` to `@lucidcms/resend`, and versions now match `@lucidcms/core`.

### Bug Fixes:

- Fixed webhook events being ignored when they happened before Lucid stored the send.
- Suppressed emails now show as failed with Resend's reason, and event types Lucid doesn't track, such as inbound mail, no longer fail the webhook.
