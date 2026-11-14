# Current Verification

- Path: `ctx/docs/code/testing.md`
- Template Version: `20261104`
- Changed: `20261111`

`test/integration/attachment.test.mjs` covers paired bridge/WebCrypto proof, key pinning, route/tuple checks, replay and invalid-proof refusal, and persistence/revision boundaries. `test/integration/presentation.test.mjs` covers closed discovery/navigation messages; confirm coverage against the current v2 contract. It rejects wrong channel, origin, source, document and duplicate fields, proves malformed discovery cannot pin a channel, verifies explicit reset and stale-channel rejection, tests same-document route preservation with revision restarting at zero, discards queued old-binding navigation on reset and termination, checks HTTPS-only origins, and verifies standalone composition has no parent listener. The paired Office/Desk browser-composition test lives in the Office package; Office unit tests cover same-frame channel renewal and HTTPS-only origins. These tests use package harnesses and simulated Window wrappers; they do not establish deployed browser key custody, all browser lifecycle races, or a complete Gate→Office→Desk→Echo vertical. Run `npm test`, `teqfw-platform .` and the selected ESM component check for local reproduction. The platform check requires a unit test for each source component; assembled delivery is also covered separately. Real signed behavior belongs to Desk Core; a Chromium Gate→Office→Desk→Echo run remains separate evidence and does not qualify every browser deployment.

`test/integration/readiness.test.mjs` covers the three readiness signals and single handoff; `capabilities.test.mjs` exercises bounded capability and context restrictions. `test/unit/Assets.test.mjs` checks the closed asset inventory, including absence of Echo-specific assets. HTTP delivery and Resource composition are exercised by Echo's integration tests against installed dependencies. These focused tests do not establish browser or LIVE acceptance.

`test/Runtime.mjs` is the shared Node.js DI test composition helper. `test/integration/application.test.mjs`, `browser-di.test.mjs` and `development.test.mjs` use its discovered namespace mappings to resolve installed package components, without sibling checkout paths. `test/unit/Assets.test.mjs` checks that the owner-broker client and SharedWorker are in the closed public asset inventory. Follow the [canonical TeqFW test composition convention](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/teqfw.md#testing-and-evolution). Browser runtime mappings are independently configured through served module URLs; these Node.js DI composition tests alone do not establish browser URL-resolution correctness.

`test/integration/dashboard.test.mjs` verifies the bounded local read projection, its lifecycle availability states, omission of raw authorization/storage data, and unavailable live observations. It does not qualify the Echo-owned rendering or a deployed Office interaction.

`npm run typecheck` is available separately for manual investigation and is not an ordinary CI gate. Its current diagnostics include project code and source contracts from installed dependencies; resolve them at their owning package boundaries.

## Verification Target Boundary

Keep executable test organization, framework conventions, fixtures, and isolation at the code level. A durable specification under `ctx/docs/verification/` states its primary declared target, observable expectation, applicability, interpretation limits, and blind spots. Distinguish project health checks from product verification; use the project-specific scope and limits above and the `adsm-ctx` testing and verification guidance.
