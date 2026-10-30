# Current Verification

- Path: `ctx/docs/code/testing.md`
- Changed: `20261030`

Run current `npm test`, `npm run typecheck`, `teqfw-platform .` and the selected ESM component check. Integration checks cover parent/origin/approval isolation, per-request failure containment, public development-host startup and asset closure, route stability and Presentation v1. Real signed behavior belongs to Desk Core; the assembled Chromium Gate→Office→Desk→Echo path supplies application evidence.

Node-only public composition modules intentionally use static Node imports and are kept out of browser paths; distinguish these composition exceptions from DI component checks. `npm pack --dry-run --ignore-scripts` checks the public artifact. Historical Mount/Snapshot suites are removed rather than treated as compatibility requirements. Do not claim an assembled runtime from isolated tests.
