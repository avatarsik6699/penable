# Change 48 — Browser test diagnostics and accessibility

## Change Metadata

Branch `feature/48-browser-test-diagnostics`. Status: shipped locally.

## Goal

Make failed Pages browser checks diagnosable from their report, screenshot and trace. Add a focused accessibility regression check to the existing Chromium suite.

## Backlog

- [x] `I1` Upload the Playwright report, failure screenshots and traces only when the browser test step fails. — _Depends on:_ —
- [x] `T1` Scan the board toolbar and the open import dialog in light and dark themes with axe. Report serious and critical violations with their selectors. — _Depends on:_ —

## Files

Modify `.github/workflows/pages.yml`, `package.json`, `package-lock.json`,
`e2e/pages/theme-page.ts` and `docs/STACK.md`. Add `e2e/themes/accessibility.spec.ts`.
Production source and existing deployment behavior are outside the change.

## Contracts

See [SPEC](../../SPEC.md) §7.2 and §8 and the [frontend test ownership rules](../../FRONTEND.md).

## Gate Checks

Use [STACK](../../STACK.md). In an isolated Chromium run, introduce an unnamed button
and verify that axe rejects it and Playwright writes the three artifact types.
Remove the temporary change and rerun both theme cases. Verify the workflow's
artifact inputs against those outputs.

## Architect Review Notes

- [x] No architect review issues recorded.

## Verification

The local Full Gate passed with 946 unit tests and 166 browser tests, including both
axe cases in Chromium. The dependency audit, secrets scan, build, Pages build, lint,
format, type check and documentation check passed. TypeScript LSP reported zero diagnostics
for the two changed TypeScript files. The independent review found no outstanding issues.
Playwriter confirmed dark theme, focus inside the import dialog and dismissal with Escape
on an isolated local Pages preview.

## Implementation Notes

- An isolated Chromium run caught `button-name` on an injected unnamed button. Its JSON report,
  failure screenshot and trace ZIP matched the workflow's upload paths. The probe was removed.
  Hosted artifact upload remains to be verified on GitHub Actions.

## Commit Message

```text
test(change-48): retain browser failures and check accessibility
```
