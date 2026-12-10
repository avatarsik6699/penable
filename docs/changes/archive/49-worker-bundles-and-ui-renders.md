# CHANGE 49 — Worker bundle deduplication, lean i18n and isolated diagnostics

## Change Metadata

| Field | Value |
|-------|-------|
| Change | `49` |
| Slug | `worker-bundles-and-ui-renders` |
| Title | Worker bundle deduplication, lean i18n and isolated diagnostics |
| Status | `archived` |
| Branch | `feature/49-worker-bundles-and-ui-renders` |

---

## Goal

Eliminate 6× duplication of localization catalogs and shared domain code across Vite production bundles and Web Workers, replace `i18next`/`react-i18next` with a lean zero-dependency typed i18n runtime, and isolate high-frequency pointer diagnostics from `WorkspaceState` so ordinary writing/hover no longer re-renders `BoardWorkspace` at 10 Hz.

---

## Backlog

### Frontend
- [x] `F1` Separate pure message descriptors in `src/shared/lib/messages/` from EN/RU translation catalogs so worker bundles never inline UI translation dictionaries, while keeping canonical `Messages.plain` and `MessageError` semantics in UI and unit tests. — _Depends on:_ —
- [x] `F2` Replace `i18next` and `react-i18next` in `src/shared/lib/i18n/` with a lean zero-dependency typed i18n engine backed by `useSyncExternalStore` and remove both packages from `package.json`/`package-lock.json`. — _Depends on:_ F1
- [x] `F3` Enable ES-module worker chunk sharing (`worker: { format: "es" }`) in `vite.config.ts`, avoid pulling `polygon-clipping`/`KleeOne` into unrelated bundles where possible, and emit a valid PWA favicon link in `scripts/pwa/plugin.mjs`. — _Depends on:_ F1, F2
- [x] `F4` Isolate high-frequency `InputDiagnostics` from `WorkspaceState` into a dedicated `WorkspaceModel` subscription consumed only by `PointerDiagnostics`, expose scalar `zoom` for `ViewportControls`, and add focused regression tests verifying zero main-state notifications on pointer diagnostics updates. — _Depends on:_ —

### Infra
- [x] `I1` Update `docs/STACK.md` and `docs/FRONTEND.md` for lean i18n, ES worker bundling and isolated diagnostics; record before/after `dist/assets/` bundle measurements and verify with Fast/Full Gate and Playwriter smoke. — _Depends on:_ F1, F2, F3, F4

---

## Files

### Create / modify
~~~
docs/changes/49-worker-bundles-and-ui-renders.md
docs/STACK.md
docs/FRONTEND.md
package.json
package-lock.json
vite.config.ts
index.html
scripts/pwa/plugin.mjs
scripts/architecture/policy.mjs
src/shared/lib/messages/
src/shared/lib/i18n/
src/app/adapters/locale-platform.ts
src/widgets/board-workspace/model/workspace-model.ts
src/widgets/board-workspace/model/workspace-model.types.ts
src/widgets/board-workspace/model/workspace-model.test.ts
src/widgets/board-workspace/hooks/use-board-workspace.ts
src/widgets/board-workspace/board-workspace.tsx
src/widgets/board-workspace/components/viewport-controls/
src/widgets/board-workspace/components/help-controls/
src/widgets/board-workspace/components/pointer-diagnostics/
src/widgets/board-workspace/components/writing-surface/native/editor-runtime.ts
src/widgets/board-workspace/components/writing-surface/writing-surface.types.ts
~~~

### Do NOT touch
- Persisted document/catalog/IDB schemas, raw stroke geometry/stabilization/rendering algorithms, selection/clipboard logic, or personal browser storage.

---

## Contracts

See [SPEC.md](../../SPEC.md) §5.1–§5.28, [FRONTEND.md](../../FRONTEND.md), and the Files list above.

---

## Gate Checks

Standard [STACK.md](../../STACK.md) Fast and Full Gates plus:
- Verify `dist/assets/` contains zero `en.ts`/`ru.ts` translation catalogs inside any worker bundle and measure raw/gzip reduction against baseline (1,681 KB raw / 527 KB gzip).
- Verify offline SW precache and worker-failure E2E fixtures continue to pass with ES module workers.
- Verify interactive Playwriter smoke on an isolated Pages preview (writing, zoom, diagnostics panel open/close retaining last pen contact, EN/RU switch, clean console).

---

## Architect Review Notes

- [x] No architect review issues recorded

---

## Implementation Notes

- `dist/assets/` total shrank from 1,681 KB raw (527 KB gzip) to 1,247 KB raw (395 KB gzip) — a 25.8% raw / 24.9% gzip reduction. All 5 workers dropped EN/RU catalogs (38.6%–45.2% smaller per worker), and `document-reader-worker`, `document-storage-worker`, and `fragment-reader-worker` also tree-shook `groupedStrokes` and `selectParts` via `BoardMasks`/`BoardBounds` plus explicit `package.json#sideEffects`.
- `polygon-clipping` and `KleeOne` remain in decode workers because `MaskDecoder.decodeMask` validates normalized clip topology via `normalizeMask` and `ItemCodec.decode` validates template bounds via `BoardBounds.visibleBounds`.
- Vite 8 / Rolldown compiles each `new Worker(new URL(..., import.meta.url))` independently even with `worker.format: "es"`, which preserves per-worker isolation and worker-fault E2E interception while emitting native ES modules.

---

## Commit Message

```
perf(change-49): deduplicate worker bundles, lean i18n and isolate diagnostics
```
