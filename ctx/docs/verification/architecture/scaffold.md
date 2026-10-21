# Repository and Group Verification

- Path: `ctx/docs/verification/architecture/scaffold.md`
- Changed: `20261021`

Primary target: [implementation boundary](../../architecture/overview.md). Secondary targets: [code](../../code/overview.md), [environment](../../environment/overview.md).

`npm run verify` orchestrates applicable local tests, type checking, namespace topology, ESM module/type-map checking, ADSM validation, package packing and source boundaries. The public factory/capability tests and packed consumers cover actual implementation: Native approval UI, harmless Echo composed through the approved Resource Adapter API and generic Desk Core Catalog, fixed complete Echo Definition and separate loopback development delivery.

Prerequisites: explicit locked install and the installed validator CLIs. src/ TeqFW topology/form and ordinary lib/ source syntax/platform checks have separate scopes. Installed consumers use tarballs, not copied production source or sibling imports. Type-only API checks do not require invented runtime components.

Passing PackageInfo tests proves identity only. Local mocked collaborator tests do not prove cryptography; genuine signed cross-package exchanges belong to the designated App group, Wire cryptography to Wire. Browser-specific field qualification requires real browser evidence. Deferred: Dynamic Catalog changes, full Mount Grant lifecycle and subsequent Snapshot revision publication, advanced async effect/authorization coordination, durable Mount/Trust/Session/execution state, production Resource execution and independently deployable production administration/configuration; SDK v1 Echo is separate.

Re-run L1 for changes to owned behavior, exports, dependencies or context; Group Full for changed cross-package contracts. Inspect actual packed allowlists and git diff --check before authorized commits. Never package environment secrets or private context.

## Application Group

Run npm run smoke for installed-artifact composition, no-Grant denial signed harmless Echo with replay/current Grant checks, and two independent adapters with multiple Operations through the installed public Core API. npm run verify:group adds forged-signature rejection before replay reservation, malformed Definition refusal during initialization (including ungranted Operations), and all four signed outcomes with request correlation, invalid-data rejection and exception uncertainty. var/verification/{smoke,full}.json records exact lock revisions, owner HEAD, command, scope and result. These are bounded functional scenarios, not production or advanced async Resource qualification.

Phase II.4.2 identity verification: real Chromium IndexedDB is exercised through
the packed RT artifact by `npm run verify:browser` in Desk RT. The Gate App
installed-artifact browser lane verifies both actual applications after reload
and profile restart, signatures with the restored installation key, distinct
profiles, zero automatic authority restoration and old-request refusal. Node
factory tests alone do not establish persistence. Stable origins/ports, profile
and effective storage partitions are prerequisites for continuity.
