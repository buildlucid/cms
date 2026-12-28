# Releasing Lucid

Every package shares its major and minor version. Patches are per package.

Each minor and major has a permanent branch, such as `release/0.22`. Patches are made there, so they never include unreleased work from `master`.

Changelog lines go under `## Unreleased`, at the top of the package's changelog. Core's changelog is the one in the root. The release command swaps the heading for the version.

The admin's changelog covers the whole package. Changes to anything it exports, such as components and hooks, go under `### Extensions:`. A change to its screens gets a line only if people would notice it.

## Release a minor or major

1. `git switch master`
2. `npm run release:version minor` (or `major`, or a version such as `0.22.0`)
3. Read the release notes in `scripts/release/notes`.
4. Commit and push.
5. `npm run release:publish`

This also creates the release branch on GitHub.

To add more work before publishing, put its changelog lines under the new version, not `## Unreleased`.

## Release a patch

1. `git switch release/0.22`
2. Make the fix, with a line under `## Unreleased` in the package's changelog. Commit it.
3. `npm run release:version patch sharp` (or several: `patch sharp s3`)
4. Commit and push.
5. `npm run release:publish`
6. `git switch master && git merge release/0.22`, then push. Don't squash it.

If a changelog conflicts, keep both parts with `## Unreleased` on top. If `package-lock.json` conflicts, run `npm install`.

For an older minor, skip step 6 and cherry-pick the fix into newer branches instead.

## Try it first

Add `--dry-run` to either command. It shows the checks, the plan and the release notes, and changes nothing else.

The notes are what GitHub will show. They come from the changelogs, so edit those instead.

## If publishing stops part way

Fix the problem and run `npm run release:publish` again. It skips what's done.

## What you need

- `npm login`, with access to publish `@lucidcms` packages
- The GitHub CLI: `brew install gh`, then `gh auth login`

`release:publish` creates the tags, so don't add them by hand. It always asks before publishing, so it needs a terminal.
