# Decisions and Deferred Contracts

- Path: `ctx/docs/architecture/decisions.md`
- Changed: `20261021`

2026-10-21 human Phase II.2 task accepts independent package ownership, L1–L4 checks and incremental extraction preserving the signed Echo vertical. Initialization remains private version 0.1.0, Apache-2.0, Node 24+ tooling and native ESM without transpilation.

Phase II.4.1 selects a bounded application entry for adapters, initial Grants and Definition support. Reusable UI/Core/RT and closed delivery remain shared; concrete Resource implementations and their complete Definitions remain application-owned. The original Echo composition is a retained regression fixture.

Deferred: Dynamic Catalog changes, full Mount Grant lifecycle and subsequent Snapshot revision publication, advanced async effect/authorization coordination, durable Mount/Trust/Session/execution state, production Resource execution and independently deployable production administration/configuration; SDK v1 Echo is separate. No new protocol, automatic retry, mandatory Resource package family, registry publication or release schedule is selected. The approved Desk API owns the adapter contract; this harmless synchronous Echo does not qualify delayed async Resource effects. Source in Git history and historical working reports retain migration provenance; they do not remain competing production owners.

Core revokeOperation(code) prevents new executor invocations immediately. This development profile publishes only the initial revision 0 Snapshot; later revocations are not synchronized to Gate. Ordinary Promise compatibility grants no authority to start delayed external effects after revocation. These cases remain excluded. Follow the canonical [rapid-evolution principle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/concepts.md#intelligent-operation-and-rapid-evolution).
