# Web Package Boundary Verification

- Path: `ctx/docs/verification/architecture/scaffold.md`
- Changed: `20261031`

Trace actual dependency imports and entrypoints. Browser composition consumes portable Core; Core remains free of DOM/IndexedDB/server imports. Gate and Office do not import Desk runtime internals. F7 now checks mutual Ed25519 possession proofs over a fresh exact-context transcript before durable relationship publication and Core channel activation; Person approval and key continuity checks remain part of Desk authority. Report focused package tests and static checks as implementation verification only, not browser deployment or full vertical conformance. Initial document availability is setup-only. Verify original signed request/result relay, unchanged channels after request failure and no automatic Invocation replay. Public delivery surfaces must serve closed assets with appropriate MIME/origin rules.

F14 focused verification covers the canonical closed v1 ready response including `deskId`, five standard routes, navigation result and route-state observation. The paired Office test exercises the browser composition helpers with simulated Window wrappers; real-browser lifecycle and embedding policy remain unqualified. The accepted [Desk Presentation Protocol](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/desk-presentation.md) owns the contract. Presentation remains independent of attachment, Gate connectivity, Wire authorization and Invocation execution.
