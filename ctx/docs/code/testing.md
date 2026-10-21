# Test Ownership

- Path: `ctx/docs/code/testing.md`
- Changed: `20261021`

test/unit/PackageInfo.test.mjs owns exactly PackageInfo. test/integration/di.test.mjs is the Node test Composition Root and checks metadata discovery, actual token resolution and singleton identity. test/package/integrity.test.mjs checks publication guardrails.

Selected source extension: .mjs. No unit-test exclusions are declared. npm test uses node:test; npm run typecheck checks source, tests and declarations using the local ai-memo compiler template, scoped to owned files rather than entire dependency trees.

[Durable verification](../verification/architecture/scaffold.md) owns checks and evidence limits.
