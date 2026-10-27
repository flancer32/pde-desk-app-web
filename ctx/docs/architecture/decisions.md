# Decisions and Deferred Contracts

- Path: `ctx/docs/architecture/decisions.md`
- Changed: `20261026`

2026-10-21 human Phase II.2 task accepts independent package ownership, L1–L4 checks and incremental extraction preserving the signed Echo vertical. Initialization remains private version 0.1.0, Apache-2.0, Node 24+ tooling and native ESM without transpilation.

Phase II.4.1 selects a bounded application entry for adapters, initial Grants and Definition support. Reusable UI/Core/RT and closed delivery remain shared; concrete Resource implementations and their complete Definitions remain application-owned. The original Echo composition is a retained regression fixture.

Deferred: Dynamic Catalog changes, Grant expansion, advanced async effect/authorization coordination, persistent Session/execution state, production Resource execution and full production administration; SDK v1 Echo is separate. No new protocol, automatic retry, mandatory Resource package family, registry publication or release schedule is selected. The approved Desk API owns the adapter contract; this harmless synchronous Echo does not qualify delayed async Resource effects. Source in Git history and historical working reports retain migration provenance; they do not remain competing production owners.

Core revokeOperation(code) prevents new executor invocations immediately. Supported reductions persist and publish a newer complete Snapshot on the established Session. Ordinary Promise compatibility grants no authority to start delayed external effects after revocation. These cases remain excluded. Follow the canonical [rapid-evolution principle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/concepts.md#intelligent-operation-and-rapid-evolution).


Phase II.5.1 adds a direct Person-controlled `Revoke call` development action
for the established Mount. Core immediately removes execution authority, then
`onSnapshot` awaits RT `update(record)` before signing and forwarding the current
complete Snapshot. The UI shows current Grants, revision and Authorization;
local commit and Office handoff never claim Gate acceptance. Failed persistence
invalidates the live Session and attempts the existing durable reconnect barrier.
Established records retain original approval and current empty Grants after
reduction. Reload restores the same installation/key and tuple-scoped record;
explicit existing-mode reconnect signs the retained current revision without
new approval or Acceptance. Initial records still commit before publication
handoff. Missing, malformed, disabled and orphaned records cannot be replaced
implicitly. No old Session/replay/Invocation state is persisted.
Only one live document per installation is supported. Grant expansion, dynamic
Catalog, `continue`, cross-endpoint Mount removal/reassociation, active-tab coordination,
automatic synchronization/retries and delayed external Resource effects remain
outside this profile. Gate persistence belongs to Gate App.

2026-10-22 user directs all browser Desks on main toward PDE v3: npm start is normal
production delivery; dev/test startup uses separate explicit scripts. Shared delivery belongs
here, concrete application selection to each Desk. Production connection inputs are browser-local,
never one server-wide Office/Gate identity. No cryptographic, Trust, Grant or Wire redesign.

Echo-D3 supersedes browser-local manual Office connection selection. Independent
startup restores the installation first; existing readiness pins the actual parent
origin/window. Existing session.hello already supplies the proposed Gate key, so
no Wire schema change or separate proposal protocol is needed. Untrusted transit
routing claims are pinned once; signed Account/Desk checks precede retained Mount
selection, and Core validates retained key/approval and handshake context. New
relationships still require explicit Person key and Mount approval. No registry
migration, active Session persistence or multi-document authority is introduced.

2026-10-26 user-directed correction accepts [Standard Desk Presentation Protocol v1](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/desk-presentation.md) and one persistent iframe document for ordinary route/layout changes. This supersedes the earlier no-new-presentation-protocol assumption, without altering Wire v1 or PDE authorization. Package allocation and current gaps are in [overview](overview.md); document replacement is restart/recovery only.
