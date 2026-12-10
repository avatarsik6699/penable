# CHANGE 52 — E2E parallelization, fixture decomposition and CI parity

## Change Metadata

| Field | Value |
|-------|-------|
| Change | `52` |
| Slug | `e2e-parallelization-and-ci` |
| Title | E2E parallelization, fixture decomposition and CI parity |
| Status | `archived` |
| Branch | `feature/52-e2e-parallelization-and-ci` |

---

## Goal

Accelerate the Playwright browser regression suite by safely parallelizing across isolated spec files while preserving per-file serial guarantees (such as the dedicated `offline` port 4209 server), decompose helper logic out of the monolithic `e2e/fixtures.ts`, and bring `npm run check:docs` into GitHub Actions CI for full parity with the local Full Gate.

---

## Backlog

### Infra
- [x] `I1` Configure bounded cross-file Playwright worker parallelism (`workers: 2`, `fullyParallel: false`) in `playwright.config.ts` and update `docs/FRONTEND.md` and `docs/STACK.md`. — _Depends on:_ —
- [x] `I2` Extract reusable E2E fixture helpers (`monitor`, `isolateWorkerFailure`, `seedRecords`, `seedLegacy`, `appearanceWriteFault`, `recoveryFixture`) from `e2e/fixtures.ts` into `e2e/fixture-helpers.ts`. — _Depends on:_ —
- [x] `I3` Add `npm run check:docs` to `.github/workflows/pages.yml` and verify Full Gate determinism across all 166 Chromium + WebKit browser tests. — _Depends on:_ I1, I2

---

## Files

### Create / modify
~~~
docs/changes/52-e2e-parallelization-and-ci.md
docs/FRONTEND.md
docs/STACK.md
playwright.config.ts
e2e/fixture-helpers.ts
e2e/fixtures.ts
.github/workflows/pages.yml
~~~

### Do NOT touch
- Production application source under `src/`, persisted schemas, or personal browser storage.

---

## Contracts

See [SPEC.md](../../SPEC.md) §7, [FRONTEND.md](../../FRONTEND.md), and [STACK.md](../../STACK.md).

---

## Gate Checks

Standard [STACK.md](../../STACK.md) Fast and Full Gates; confirm all 166 Chromium + WebKit tests pass cleanly under multi-worker execution and record before/after E2E wall time.

---

## Architect Review Notes

- [x] No architect review issues recorded

---

## Implementation Notes

- Tried `workers: 3` first (165/166 in 4.6m), where CPU contention with the 1M-point `performance.spec.ts` caused a single 30s timeout in `editor-ux.spec.ts:3`. Settled on `workers: 2` (`fullyParallel: false`), which passed 166/166 Chromium + WebKit tests cleanly in **4.8m** (down from ~7.1–8.0m with `workers: 1`, ~33–40% faster) with zero flakes while preserving per-file serial guarantees (dedicated `offline` port 4209 server and clipboard isolation).

---

## Commit Message

```
chore(change-52): parallelize E2E specs, split fixture helpers and add docs check to CI
```
