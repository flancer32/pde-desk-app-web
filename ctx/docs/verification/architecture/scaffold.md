# Web Package Boundary Verification

- Path: `ctx/docs/verification/architecture/scaffold.md`
- Changed: `20261031`

Trace actual dependency imports and entrypoints. Browser composition consumes portable Core; Core remains free of DOM/IndexedDB/server imports. Gate and Office do not import Desk runtime internals. F7 now checks mutual Ed25519 possession proofs over a fresh exact-context transcript before durable relationship publication and Core channel activation; Person approval and key continuity checks remain part of Desk authority. Report focused package tests and static checks as implementation verification only, not browser deployment or full vertical conformance. Initial document availability is setup-only. Verify original signed request/result relay, unchanged channels after request failure and no automatic Invocation replay. Public delivery surfaces must serve closed assets with appropriate MIME/origin rules.

F14 is a confirmed canonical presentation deviation: the Desk implements all five local routes but uses extra negotiation fields and omits `deskId` from its ready response; Office advertises only four routes and expects the noncanonical fields. The current pair cannot establish canonical presentation-ready state. The accepted [Desk Presentation Protocol](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/desk-presentation.md) requires the closed v1 shape and five standard routes. Presentation remains independent of Wire authorization and Invocation execution.
