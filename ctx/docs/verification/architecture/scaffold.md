# Repository and Group Verification

- Path: `ctx/docs/verification/architecture/scaffold.md`
- Changed: `20261021`

Primary target: [implementation boundary](../../architecture/overview.md). Secondary targets: [code](../../code/overview.md), [environment](../../environment/overview.md).

`npm run verify` orchestrates applicable local tests, type checking, namespace topology, ESM module/type-map checking, ADSM validation, package packing and source boundaries. The public factory/capability tests and packed consumers cover actual implementation: Native approval UI, harmless Echo composed through the approved Resource Adapter API and generic Desk Core Catalog, fixed complete Echo Definition and separate production/development HTTP delivery.

Prerequisites: explicit locked install and the installed validator CLIs. src/ TeqFW topology/form and ordinary lib/ source syntax/platform checks have separate scopes. Installed consumers use tarballs, not copied production source or sibling imports. Type-only API checks do not require invented runtime components.

Passing PackageInfo tests proves identity only. Local mocked collaborator tests do not prove cryptography; genuine signed cross-package exchanges belong to the designated App group, Wire cryptography to Wire. Browser-specific field qualification requires real browser evidence. Deferred: Dynamic Catalog changes, Grant expansion, advanced async effect/authorization coordination, persistent Session/execution state, production Resource execution and full production administration; SDK v1 Echo is separate.

Select fast, targeted owner, direct-consumer and group checks from the canonical scope/risk policy. Context-only edits require documentation validation, not runtime L1; L3 requires an explicit cross-boundary risk or audit. Inspect actual packed allowlists and git diff --check before authorized commits. Never package environment secrets or private context.

## Application Group

Use npm run smoke for installed-artifact composition, a valid signed relationship and one authorized harmless Echo result. The explicit npm run verify:group retains no-Grant/revoked-Grant denial, replay and multiple independent adapters, plus forged-signature rejection before replay reservation, malformed Definition refusal during initialization (including ungranted Operations), and all four signed outcomes with request correlation, invalid-data rejection and exception uncertainty. var/verification/{smoke,full}.json records exact lock revisions, owner HEAD, command, scope and result. These are bounded functional scenarios, not production or advanced async Resource qualification.

Phase II.4.2 identity verification: real Chromium IndexedDB is exercised through
the packed RT artifact by `npm run verify:browser` in Desk RT. The Gate App
installed-artifact browser lane verifies both actual applications after reload
and profile restart, signatures with the restored installation key, distinct
profiles, zero automatic authority restoration and old-request refusal. Node
factory tests alone do not establish persistence. Stable origins/ports, profile
and effective storage partitions are prerequisites for continuity.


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

Production delivery tests additionally verify Office-independent startup, release identity,
HTML/JS MIME, closed routing, Host/method refusal and public browser connection validation.
Concrete consumers qualify npm start from the slim CI artifact and bounded SIGTERM shutdown.
HTTP qualification does not certify independent field Trust/Office/browser behavior.
