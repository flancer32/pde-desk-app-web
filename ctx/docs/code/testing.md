# Test Layout

- Path: `ctx/docs/code/testing.md`
- Changed: `20261021`

Run `npm run verify` after installing the committed dependency graph. test/unit mirrors namespace-addressed src components. test/integration owns factory/capability behavior with controlled collaborators; test/package owns manifest/packing/installed-consumer guarantees. All use node:test.

Group commands, where present, have bounded scopes recorded in the verification specification.

[Verification specification](../verification/architecture/scaffold.md) owns the expected corridor and evidence limits; current run reports are separate evidence.

The shared Echo adapter is typechecked against the installed Desk API. Local tests cover exact text semantics and explicit pre-Resource validation refusals across JSON shapes. Signed installed-artifact group tests cover authorized and empty Snapshots, explicit Mount approval, successful Echo, no Grants, Code-based revocation, replay and forgery rejection. Core executionCount measures adapter invocation attempts; adapter refusal need not mean a Resource interaction occurred.

Group Smoke explicitly selects the multi-adapter public Core scenario. Group Full also checks complete Definition initialization, exact signed outcomes/data/correlation, malformed executor data and secret-filtered exceptions/rejections. These use installed public API/Core/RT/Wire packages; the application continues composing the same Echo adapter in Node and browser.
