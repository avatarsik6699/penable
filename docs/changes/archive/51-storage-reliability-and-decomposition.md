# CHANGE 51 — Storage reliability, shared IDB driver and coordinator cleanup

## Change Metadata

| Field | Value |
|-------|-------|
| Change | `51` |
| Slug | `storage-reliability-and-decomposition` |
| Title | Storage reliability, shared IDB driver and coordinator cleanup |
| Status | `archived` |
| Branch | `feature/51-storage-reliability-and-decomposition` |

---

## Goal

Close subtle reliability and race-condition gaps across `FragmentReader`, `RasterJob`, `AppPlatform`, and `BoardLibrarySession`; extract a shared low-level IndexedDB driver and cut redundant `getKey` reads; unify the 8 per-schema recovery export props into a single typed `BackupSlot` callback; deduplicate identical settings CSS; and reduce cognitive complexity in `PointerBinding` and `BoardClipboard.paste`.

---

## Backlog

### Frontend
- [x] `F1` Harden worker/platform reliability: add `CreditWindow` backpressure, explicit error `return`, and `onmessageerror` to `FragmentReader`/`fragment-reader-worker`; add `onmessageerror` to `RasterJob`; clean up superseded `installing` `statechange` listeners in `AppPlatform.observe`; keep `BoardLibrarySession` catalog synchronized if `activate()` fails after IDB update. — _Depends on:_ —
- [x] `F2` Extract shared IndexedDB connection/transaction/readRecord driver (`src/features/board-document/adapters/idb-driver.ts`) used by both `indexeddb.ts` and `library-indexeddb.ts`, consolidating open/upgrade/transaction/pending-drain boilerplate. — _Depends on:_ F1
- [x] `F3` Unify the 8 recovery export callbacks (`previous`, `upgrade`, `schema3..6`, `library`, `raw`) into a typed `BackupSlot` export handler across `WorkspaceModel`, `BoardWorkspace`, `StoragePanel`, and `StorageDetails`, and deduplicate identical settings CSS via a shared `SettingsSelect` primitive. — _Depends on:_ —
- [x] `F4` Decompose complex native coordinators: extract duplicated pointer blocking guards in `pointer-binding.ts` and decompose `BoardClipboard.paste` into cohesive helper methods while preserving exact behavior and test coverage. — _Depends on:_ F1

### Infra
- [x] `I1` Update `scripts/architecture/policy.mjs` for `idb-driver.ts`, add targeted regression tests, run Fast Gate, LSP diagnostics, independent review, and Full Gate E2E suite. — _Depends on:_ F1, F2, F3, F4

---

## Files

### Create / modify
~~~
docs/changes/51-storage-reliability-and-decomposition.md
scripts/architecture/policy.mjs
src/features/board-document/board-document.types.ts
src/features/board-document/index.ts
src/features/board-document/adapters/idb-driver.ts
src/features/board-document/adapters/indexeddb.ts
src/features/board-document/adapters/library-indexeddb.ts
src/features/board-document/adapters/fragment-reader.types.ts
src/features/board-document/adapters/fragment-reader.ts
src/features/board-document/adapters/fragment-reader-worker.ts
src/features/board-document/adapters/fragment-reader.test.ts
src/features/board-document/modules/library/board-library-session.ts
src/features/board-document/components/storage-panel/
src/features/app-availability/adapters/app-platform.ts
src/widgets/board-workspace/model/workspace-model.ts
src/widgets/board-workspace/board-workspace.tsx
src/widgets/board-workspace/components/writing-surface/native/rendering/raster-job.ts
src/widgets/board-workspace/components/writing-surface/native/bindings/pointer-binding.ts
src/widgets/board-workspace/components/writing-surface/native/clipboard/board-clipboard.ts
src/app/components/language-settings/
src/app/components/theme-settings/
src/shared/ui/
~~~

### Do NOT touch
- Persisted document/catalog/IDB v1 schemas, stroke geometry/rendering output, or personal browser storage.

---

## Contracts

See [SPEC.md](../../SPEC.md) §5.6–§5.28, [FRONTEND.md](../../FRONTEND.md), and the Files list above.

---

## Gate Checks

Standard [STACK.md](../../STACK.md) Fast and Full Gates.

---

## Architect Review Notes

- [x] No architect review issues recorded

---

## Implementation Notes

- `IdbDriver.readRecord` retains parallel `store.get(key)` + `store.getKey(key)` inside the same readonly transaction so existing transaction-order tests and missing-vs-stored-undefined semantics stay identical while removing ~330 LOC of duplicated open/upgrade/transaction/drain boilerplate across `indexeddb.ts` and `library-indexeddb.ts`.
- `BoardClipboard.paste` keeps the synchronous `!navigator.clipboard?.read && ownAdvertised` rejection path in `paste()` before entering `acquireAsyncClipboard` so synchronous paste-event guards settle without an extra microtask delay.

---

## Commit Message

```
refactor(change-51): harden worker/storage reliability, unify backups and decompose coordinators
```
