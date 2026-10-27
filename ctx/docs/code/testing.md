# Test Layout

- Path: `ctx/docs/code/testing.md`
- Changed: `20261021`

When full L1 is selected, run `npm run verify` against the explicitly installed committed graph. test/unit mirrors namespace-addressed src components. test/integration owns factory/capability behavior with controlled collaborators; test/package owns manifest/packing/installed-consumer guarantees. All use node:test.

Group commands, where present, have bounded scopes recorded in the verification specification.

[Verification specification](../verification/architecture/scaffold.md) owns the expected corridor and evidence limits; current run reports are separate evidence.

The shared Echo adapter is typechecked against the installed Desk API. Local tests cover exact text semantics and explicit pre-Resource validation refusals across JSON shapes. Signed installed-artifact group tests cover authorized and empty Snapshots, explicit Mount approval, successful Echo, no Grants, Code-based revocation, replay and forgery rejection. Core executionCount measures adapter invocation attempts; adapter refusal need not mean a Resource interaction occurred.

Group Smoke selects one authorized signed Echo. The multi-adapter public Core scenario remains in Group Full. Group Full also checks complete Definition initialization, exact signed outcomes/data/correlation, malformed executor data and secret-filtered exceptions/rejections. These use installed public API/Core/RT/Wire packages; the application continues composing the same Echo adapter in Node and browser.

## Local Fast and Scope Selection

Select checks using the [canonical verification policy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md); external standards follow the [modern-first strategy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/teqfw.md#modern-first-external-standards). After explicit locked installation, routine L0 is `npm run verify:fast`:

```bash
node --test test/integration/application.test.mjs
```

Actual application asset composition and independent host lifetime. This bounded check does not replace full L1 or cross-package qualification. Documentation-only edits use context/affected-reference validation and `git diff --check` without unrelated runtime suites. Deep behavior checks stay at their owner; signatures, authority, Grants, replay, durable state and uncertainty changes require their targeted negative/failure coverage.

`npm run verify` retains the complete L1 suite. `npm run smoke` is L2: Installed Desk App/Core/RT/Wire establish one signed relationship and return one authorized harmless Echo result with real cryptography. `npm run verify:group` retains explicit L3; do not run it automatically for routine edits. Report exact commands/results and omitted levels.

Production integration checks cover independent delivery/release identity, closed assets,
MIME, foreign Host/method/path refusal and server input validation. Connection tests cover
multiple stored contexts, public-only input validation and denied/corrupt storage.
Concrete consumers additionally qualify packaged npm start and SIGTERM without test Office
configuration. Existing development delivery and signed suites remain available.

Echo-D3 `npm run verify:browser` is explicit Chromium qualification. Set
`PDE_PLAYWRIGHT_MODULE`, `PDE_CHROMIUM_EXECUTABLE` and `PDE_OFFICE_APP_ARTIFACT`
(the absolute path of an `npm pack` Office App tarball). It installs the packed
Desk App and its locked installed dependencies offline, and serves the packed
Office installation-channel with the actual Wire codec. It checks standalone
startup, stable installation, no registration/referrer dependency, signed new
Trust/Mount approvals, Echo execution, existing reconnect, durable Grant reduction
and denied/corrupt storage and protocol failures. Gate signing is a controlled
cryptographic fixture; this does not qualify Gate HTTP authentication, production
clock bounds, deployment or cross-site storage partition behavior. RT owns detailed
identity/storage qualification and protocol/Core own deep cryptographic checks.
Optional `PDE_ECHO_ARTIFACT` selects application/resource/definition assets from
an Echo `npm pack` tarball instead of the shared harmless regression fixture.
The browser evidence includes its SHA-256; the concrete App group separately
qualifies installed package composition and delivery.

The `qualification/mount-removal.mjs` browser scenario exercises direct local Mount selection, confirmation, IndexedDB deletion, preservation of another record and reload without Office. It uses an injected relationship validator fixture; cryptographic validation is covered separately by the owning Core tests. Supply `PDE_PLAYWRIGHT_MODULE`, `PDE_CHROMIUM_EXECUTABLE` and `PDE_MOUNTS_SOURCE` for the Web RT implementation under test.
