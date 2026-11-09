# Web Package Boundary Verification

- Path: `ctx/docs/verification/architecture/scaffold.md`
- Changed: `20261109`

Primary target: [browser composition](../../architecture/overview.md); secondary target: [integration](../../architecture/integration.md). Apply the selected package and paired checks described below after installing the project dependencies. Observations are bounded to the selected checks and runtime.

Trace actual dependency imports and entrypoints. Browser composition consumes portable Core; Core remains free of DOM/IndexedDB/server imports. Gate and Office do not import Desk runtime internals. F7 now checks mutual Ed25519 possession proofs over a fresh exact-context transcript before durable relationship publication and Core channel activation; Person approval and key continuity checks remain part of Desk authority. Report focused package tests and static checks as implementation verification only, not browser deployment or full vertical conformance. Initial document availability is setup-only. Verify original signed request/result relay, unchanged channels after request failure and no automatic Invocation replay. Public delivery surfaces must serve closed assets with appropriate MIME/origin rules.

F14 focused verification covers the canonical closed v1 ready response including `deskId`, five standard routes, navigation result and route-state observation. The paired Office test exercises the browser composition helpers with simulated Window wrappers; real-browser lifecycle and embedding policy remain unqualified. The accepted [Desk Presentation Protocol](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/desk-presentation.md) owns the contract. Presentation remains independent of attachment, Gate connectivity, Wire authorization and Invocation execution.

Target F7 producer checks cover candidate key and signed exact tuple, trusted parent/origin, Office-key continuity and approval, invalid or stale proof, cancellation, bounded approval timeout and commit-before-confirmation. A lost confirmation must not be represented as a Desk rollback. Verify channel close does not call `detach` or claim revocation. Pair with Office's candidate review and persistence checks; a smallest assembled browser check covers real frame/document origin and confirmation handling. These target cases do not claim current no-copy interoperability.

For Node delivery, `test/integration/cli-start.test.mjs` launches the CLI with CFG settings, checks the served entry and trusted Office configuration, and verifies signal shutdown. This does not qualify browser behavior or deployed reverse-proxy configuration.
