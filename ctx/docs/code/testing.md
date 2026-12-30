# Current Verification

- Path: `ctx/docs/code/testing.md`
- Template Version: `20261104`
- Changed: `20261230`

Verify `connectOrigins` in both hosts: omitted or empty configuration adds no external HTTPS origins; configured exact HTTPS origins appear in the Resource `connect-src` without changing existing WebSocket rules. Invalid entries, including wildcards, non-HTTPS URLs, credentials, paths, queries, fragments and duplicates, fail visibly. Header tests do not establish provider CORS or live API access.

Focused attachment checks exercise fresh proofs, key pins, tuple and relationship revisions. Paired Office/Desk tests cover bootstrap source, origin, request correlation and candidate UUID, automatic Add and separate no-write offline reconnect. Verify hidden execution with failed UI initialization and originating-iframe routing. Browser smoke covers standalone routes and selector; simulated browser wrappers do not establish deployed key custody or lifecycle.

`test/integration/readiness.test.mjs` covers the three readiness signals and single handoff; `capabilities.test.mjs` exercises bounded capability and context restrictions. `test/unit/Assets.test.mjs` checks the closed asset inventory, including absence of Echo-specific assets. HTTP delivery and Resource composition are exercised by Echo's integration tests against installed dependencies. These focused tests do not establish browser or LIVE acceptance.

`test/integration/resource-composition.test.mjs` verifies that stateless applications may omit the optional document Resource lifecycle hook, malformed hooks fail composition validation, and Desk starts a valid hook before connecting the PDE Runtime or returning from embedded execution. The Resource hook remains nonblocking for PDE readiness.

`test/Runtime.mjs` is the shared Node.js DI test composition helper. `test/integration/application.test.mjs`, `browser-di.test.mjs` and `development.test.mjs` use its discovered namespace mappings to resolve installed package components, without sibling checkout paths. `test/unit/Assets.test.mjs` checks that the owner-broker client and SharedWorker are in the closed public asset inventory. Follow the [canonical TeqFW test composition convention](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/teqfw.md#testing-and-evolution). Browser runtime mappings are independently configured through served module URLs; these Node.js DI composition tests alone do not establish browser URL-resolution correctness.

`test/integration/dashboard.test.mjs` verifies the bounded local read projection, its lifecycle availability states, omission of raw authorization/storage data, and unavailable live observations. `test/integration/capabilities.test.mjs` and `test/integration/storage.test.mjs` verify that a confirmed clean-install reset closes the owner, deletes only `pde-desk` and obsolete `pde-desk-v3`, and reloads; cancellation and embedded-owner refusal do not mutate storage. It does not qualify the Echo-owned rendering or a deployed Office interaction.

`npm run typecheck` is available separately for manual investigation and is not an ordinary CI gate. Its current diagnostics include project code and source contracts from installed dependencies; resolve them at their owning package boundaries.

## Diagnostic execution acceptance

Apply the [canonical diagnostic and test visibility contract](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md#diagnostic-execution-and-test-visibility) to Desk receipt, admission, Resource handoff, state and failure. A deliberately rejected request must expose its useful safe local cause to the assembled browser test, even if Office receives a generic response; use existing correlation identifiers and preserve execution uncertainty. Cover relevant frames/workers and failure output, test source filtering through the actual host configuration, and record baseline failure before implementation. Document how to inspect Desk-local browser output. These are target expectations, not a claim of current conformance.

## Verification Target Boundary

Keep executable test organization, framework conventions, fixtures, and isolation at the code level. A durable specification under `ctx/docs/verification/` states its primary declared target, observable expectation, applicability, interpretation limits, and blind spots. Distinguish project health checks from product verification; use the project-specific scope and limits above and the `adsm-ctx` testing and verification guidance.

For the accepted selector target, verify general Overview without a selection, selected Office detail alongside overall Desk context, switching and returning to general view, empty and unavailable Office data, independent selector availability, evidence-supported Activity filtering and separated Settings scopes. Use representative attached-Office state where available and report unavailable authentication or session checks. Verify direct `/pde/access#office=<UUID>`, matching owner evidence, deliberate Office switching and dependent Policy selection, PDE navigation and reload, absent selector, and invalid or unknown selection without broadened reads or mutations before explicit recovery. Verify a standalone tab may close while hidden bridge execution remains usable. These are required checks, not a claim of implementation or a passing run.

Verify the applicable [resource-first Desk acceptance](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md#resource-first-journeys-and-acceptance), including direct root and PDE entry, independent Resource startup, verified Office overview and Consumer-first Access, selector recovery and preservation, scoped state and activity, and preservation of existing configuration and authority. These are acceptance requirements, not evidence of a passing run.
