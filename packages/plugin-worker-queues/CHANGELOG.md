# @lucidcms/worker-queues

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

- Renamed from `@lucidcms/plugin-worker-queues` to `@lucidcms/worker-queues`, and versions now match `@lucidcms/core`.
- Renamed `workerQueueAdapter()` and `WorkerQueueAdapterOptions` to `workerQueuesAdapter()` and `WorkerQueuesAdapterOptions`.

### Bug Fixes:

- Fixed one slow job stopping the worker from starting any other job until it finished, even with slots free.
- Fixed delayed jobs and retries running up to 30 seconds late on a quiet worker.
