# Current Verification

- Path: `ctx/docs/code/testing.md`
- Changed: `20261031`

`test/integration/attachment.test.mjs` covers paired bridge/WebCrypto proof, key pinning, route/tuple checks, replay and invalid-proof refusal, and persistence/revision boundaries. `test/integration/presentation.test.mjs` covers closed v1 discovery/navigation messages and rejects wrong channel, origin, source, document and duplicate fields. The paired Office/Desk browser-composition test lives in the Office package. These tests use package harnesses and simulated Window wrappers; they do not establish deployed browser key custody, all browser lifecycle races, or a complete Gate→Office→Desk→Echo vertical. Run `npm test`, `npm run typecheck`, `teqfw-platform .` and the selected ESM component check for local reproduction. The current platform check is valid with no violations; `teqfw-platform.json` carries the validator-owned exclusions for Node-only delivery/composition modules, whose assembled delivery remains covered separately. Real signed behavior belongs to Desk Core; a Chromium Gate→Office→Desk→Echo run remains separate evidence and does not qualify every browser deployment.

Node-only public composition modules intentionally use static Node imports and are kept out of browser paths; distinguish these composition exceptions from DI component checks. `npm pack --dry-run --ignore-scripts` checks the public artifact. Historical Mount/Snapshot suites are removed rather than treated as compatibility requirements. Do not claim an assembled runtime from isolated tests.
