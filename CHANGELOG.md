# Changelog

## [0.4.1] - 2026-12-11
### Fixed
- `bin.oflow` no longer carries a leading `./` (`dist/cli/index.js` instead of `./dist/cli/index.js`). npm stripped it on publish and warned "npm auto-corrected some errors ... run npm pkg fix" on every publish.
- `require("orinocoflow/package.json")` threw `ERR_PACKAGE_PATH_NOT_EXPORTED`. The `exports` map now includes `"./package.json": "./package.json"`, which some tooling reads to inspect the installed package.

### Notes
- The npm registry has a `0.3.3` (published 2026-03-31) that never existed in git as a tag and has no entry in this changelog.

## [0.4.0] - 2026-12-07
### Added
- Handler context: handlers receive a third argument `ctx = { signal, runId, nodeId, attempt, emit }`. Two-argument handlers keep working.
- `RunOptions.runId` / `ResumeOptions.runId`; the run id also appears on the `workflow_start` event.
- `ctx.emit(data)` emits a `node_log` event for the node.
- Node field `timeout_ms`: aborts `ctx.signal` and fails the node with the new `NodeTimeoutError` (a `HandlerError` subclass).
- Node field `retries`: re-runs a failed handler before failing; emits `node_retry`.
- Node field `on_error`: routes a failed node to another node and records `state.__error__`; emits `node_failed` and an `edge_taken` with `edgeType: "error"`.
- `ResumeOptions.parallelMerge`, which `resumeWorkflow` now passes through.
- MIT licence (`LICENSE`, `"license": "MIT"` in package.json).

### Changed
- Cancellation (`signal`) and parallel fail-fast now take effect during a running handler, not only between nodes. A run aborted during its last node now throws `WorkflowAbortedError` instead of completing.
- `validateParallelWorkflow` also validates `timeout_ms`, `retries` and `on_error`.
- Upgraded `zod` to 4.x (fixes GHSA-mrhx-c7xc-m3w5) and `yaml` to 2.9. The exported Zod schemas (`WorkflowSchema`, `EdgeSchema`, …) are now Zod 4 schemas.
- Dev tooling: `vitest` 5, `vite` 8, `tsup` 9, `tsx` 4.23, and `@types/node` 22 added so `npm run typecheck` passes. Running the test suite needs Node 22.12+; the published package still supports Node 18+.

### Fixed
- `require("orinocoflow/compile")` threw `ERR_PACKAGE_PATH_NOT_EXPORTED`: the `./compile` subpath exported only `import` and `types`, although `dist/cli/compile.cjs` ships in the tarball. The subpath now has a `require` condition.

## [0.3.2] - 2026-04-01
### Added
- `enteredViaEdge` metadata on `SuspendedExecution` snapshots, mirroring the last `edge_taken` into an interrupt to simplify host integrations around retries and handoffs.

## [0.3.1] - 2026-03-30
### Added
- Expanded `parallelMerge` to accept a custom merge function for more flexible result aggregation.

---

## [0.3.0] - 2026-03-30
### Changed
- Updated `package.json` metadata to better surface examples and versioning.
- Enhanced `README` and examples with clearer Node.js version requirements.
- Switched versioning guidance to reference `orinocoflow_version`.

---

## [0.2.0] - 2026-03-17
### Changed
- Removed the Bun runtime requirement to simplify usage in standard Node.js environments.
- Updated the example script to match the new runtime assumptions.

---

## [0.1.0] - 2026-03-12
### Added
- Initial `orinocoflow` library including core orchestration primitives, tests, examples, and documentation.
- Node-compatible CLI and dual build outputs for both library and CLI usage.
- Support for interrupt/resume flows, retry limits, and Bun source export in early workflows.
- Project branding assets including logo and initial README setup for npm publish.


---

All notable changes to this project will be documented in this file.

The format is inspired by [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

