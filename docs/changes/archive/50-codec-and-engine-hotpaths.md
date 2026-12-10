# CHANGE 50 — Codec, base64 and engine hot-path optimizations

## Change Metadata

| Field | Value |
|-------|-------|
| Change | `50` |
| Slug | `codec-and-engine-hotpaths` |
| Title | Codec, base64 and engine hot-path optimizations |
| Status | `archived` |
| Branch | `feature/50-codec-and-engine-hotpaths` |

---

## Goal

Remove redundant serialization/parsing and temporary multi-megabyte allocations on autosave/export/clipboard paths, speed up base64 image decoding from linear scans to O(1) lookup, optimize hot-path geometry/rendering allocations, and add a pure spatial grid index in `entities/board` to accelerate large-scene frustum culling and erasing while preserving exact drawing order and raster output.

---

## Backlog

### Frontend
- [x] `F1` Replace linear `ALPHABET.indexOf` scans in `ImageAssets.decodeBase64` with a static `Int8Array(128)` lookup table preserving exact error precedence and canonical padding checks. — _Depends on:_ —
- [x] `F2` Add zero-allocation UTF-8 byte length calculation in `DocumentCodec` and remove redundant double `JSON.parse` / repeated `encodeDocument` work in `DocumentCodec.serializeDocument`, `FragmentCodec.serialize`, and `jobs-worker.ts` while preserving strict validation and exact wire output. — _Depends on:_ F1
- [x] `F3` Optimize hot-path engine allocations: scalar `BoardTransforms.bounds`, fast `BoardIds.allocateStrokeId`, zero-`JSON.stringify` stroke profile keys, `TemplatePlacement.arm`, module-level `Intl.Segmenter` + binary-search wrapping in `TextPaint.layout`, fast AABB rejection in `BoardText.atPoint`, and incremental `canonicalGroups` append in `CanvasRenderer.commit`. — _Depends on:_ —
- [x] `F4` Implement pure `BoardSpatialIndex` grid in `src/entities/board/regions/` (threshold >= 256 items, stamp deduplication, exact Z-order) and integrate into `CanvasRenderer.flush` and `EraserInput.append` with exact-equivalence unit tests. — _Depends on:_ F3

### Infra
- [x] `I1` Verify all unit tests, `bench:history`, `bench:lifecycle`, architecture policies, LSP diagnostics, independent review, and Full Gate E2E suite. — _Depends on:_ F1, F2, F3, F4

---

## Files

### Create / modify
~~~
docs/changes/50-codec-and-engine-hotpaths.md
src/features/board-document/modules/image-assets/image-assets.ts
src/features/board-document/modules/codec/document-codec.utils.ts
src/features/board-document/modules/codec/document-codec.ts
src/features/board-document/modules/fragments/fragment-codec.ts
src/features/board-document/modules/jobs/jobs-worker.ts
src/entities/board/stroke-ids.ts
src/entities/board/transforms/transforms.ts
src/entities/board/board-text.ts
src/entities/board/geometry/source-geometry.ts
src/entities/board/writing/pressure-outline.ts
src/entities/board/regions/modules/ink/ink.utils.ts
src/entities/board/regions/spatial-index.ts
src/entities/board/regions/spatial-index.test.ts
src/entities/board/regions/index.ts
src/entities/board/index.ts
src/entities/board/input/eraser.ts
src/widgets/board-workspace/components/writing-surface/native/templates/template-placement.ts
src/widgets/board-workspace/components/writing-surface/native/rendering/text-paint.ts
src/widgets/board-workspace/components/writing-surface/native/rendering/renderer.ts
~~~

### Do NOT touch
- Persisted document/catalog/IDB schemas, raw stroke point coordinates/stabilization algorithms, exact raster appearance, or personal browser storage.

---

## Contracts

See [SPEC.md](../../SPEC.md) §5.4–§5.19, [FRONTEND.md](../../FRONTEND.md), and the Files list above.

---

## Gate Checks

Standard [STACK.md](../../STACK.md) Fast and Full Gates plus `npm run bench:history` and `npm run bench:lifecycle`.

---

## Architect Review Notes

- [x] No architect review issues recorded

---

## Implementation Notes

None

---

## Commit Message

```
perf(change-50): optimize codec serialization, base64 decode and engine hot paths
```
