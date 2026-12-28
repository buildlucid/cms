# @lucidcms/sharp

## v0.21.0-alpha.3

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.2

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.1

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.21.0-alpha.0

> No changes. Released to keep this package's version in line with the other Lucid packages.

## v0.20.0-alpha.0

### Features:

- Resized JPEGs now keep their HDR gain map.

### Breaking Changes:

- Renamed from `@lucidcms/plugin-sharp` to `@lucidcms/sharp`, and versions now match `@lucidcms/core`.
- Renamed `sharpMediaDeliveryAdapter()` to `sharpDeliveryAdapter()`.

### Bug Fixes:

- Fixed resized images that keep their format being named as JPEG, and decoded images being held in memory. Originals over 100 megapixels are now served as they are.
- Fixed PQ and HLG HDR images looking washed out when resized, as they're now tone-mapped.
