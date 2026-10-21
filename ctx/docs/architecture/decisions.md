# Decisions and Deferred Contracts

- Path: `ctx/docs/architecture/decisions.md`
- Changed: `20261021`

2026-10-21 human Phase II.2 task accepts independent package ownership, L1–L4 checks and incremental extraction preserving the signed Echo vertical. Initialization remains private version 0.1.0, Apache-2.0, Node 24+ tooling and native ESM without transpilation.

Phase II.4.1 selects a bounded application entry for adapters, initial Grants and Definition support. Reusable UI/Core/RT and closed delivery remain shared; concrete Resource implementations and their complete Definitions remain application-owned. The original Echo composition is a retained regression fixture.

Deferred: Dynamic Catalog changes, full Mount Grant lifecycle and subsequent Snapshot revision publication, advanced async effect/authorization coordination, Gate durability, persistent Session/execution state, production Resource execution and independently deployable production administration/configuration; SDK v1 Echo is separate. No new protocol, automatic retry, mandatory Resource package family, registry publication or release schedule is selected. The approved Desk API owns the adapter contract; this harmless synchronous Echo does not qualify delayed async Resource effects. Source in Git history and historical working reports retain migration provenance; they do not remain competing production owners.

Core revokeOperation(code) prevents new executor invocations immediately. This development profile publishes only the initial revision 0 Snapshot; later revocations are not synchronized to Gate. Ordinary Promise compatibility grants no authority to start delayed external effects after revocation. These cases remain excluded. Follow the canonical [rapid-evolution principle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/concepts.md#intelligent-operation-and-rapid-evolution).


Phase II.4.3 browser composition loads the tuple-scoped established Mount through
Desk RT and Core validation after installation identity. A new relationship is
stored only after explicit key/Mount approvals and signed Acceptance/publication;
local persistence is not proof that Gate accepted it. Missing records remain new,
but reject incoming existing-mode Hello. Existing records require pinned-key and
Authorization continuity, fresh Challenge/Confirm and unchanged Snapshot, with
no repeated approval or Acceptance. Publication is handed to Office only after
the initial record commits. Existing/orphaned records are never overwritten by
new establishment. Failed storage stops initialization/publication without a
temporary fallback. `onRevoke` invalidates execution and durably disables future
reconnect before resolving; Grant-change Snapshot synchronization is deferred.
Only stable origin/storage, one live document per installation and the same
volatile Gate process are supported. No old Session, replay, Invocation or
Operator Permission is persisted. Gate persistence, `continue`, general Mount
removal/reassociation, revisions and concurrent active tabs remain deferred.
