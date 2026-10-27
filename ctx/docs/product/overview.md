# Package Purpose

- Path: `ctx/docs/product/overview.md`
- Changed: `20261025`

Browser Desk composition and presentation. This repository owns exactly `@flancer32/pde-desk-app-web`.

Current implemented scope: reusable native approval UI and Desk Core/RT browser composition, application-selected Resource Adapters, complete Definitions and explicit initial Grants, plus separate loopback delivery. A default harmless Echo fixture preserves the original single-Desk regression. Concrete Echo and Echo2 Resources live in their own application packages.

Excluded responsibilities retained from initialization: A DI security sandbox for third-party JavaScript, mandatory Office startup and production Resource integrations. This application owns the bounded demonstration Echo; generic Desk infrastructure does not.

The canonical [desk component](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/components/desk.md) owns PDE meaning. This context owns package facts only; planned behavior is not implementation evidence. See [reusable Desk experience scope](desk-experience.md) for the package's role in the common Person-facing experience.


Phase II.5.1 adds a direct Person-controlled `Revoke call` development action
for the established Mount. Core immediately removes execution authority, then
`onSnapshot` awaits RT `update(record)` before signing and forwarding the current
complete Snapshot. The UI shows current Grants, revision and Authorization;
local commit and Office handoff never claim Gate acceptance. Failed persistence
invalidates the live Session and attempts the existing durable reconnect barrier.
Established records retain original approval and current empty Grants after
reduction. Reload restores the same installation/key and tuple-scoped record;
explicit existing-mode reconnect signs the retained current revision without
new approval or Acceptance. New relationships commit with a null Snapshot
before signed Trust Acceptance is handed to Office. One explicit Person
decision covers the proposed Gate key, Account and initial Grants; the UI
keeps Gate confirmation uncertain until independent evidence arrives.
After explicit approval and signed Acceptance handoff, the browser immediately publishes the initial Snapshot through the existing Core publication capability. The signed messages remain separate; Gate acceptance is not inferred. Missing,
malformed, disabled and orphaned records cannot be replaced implicitly. No old Session/replay/Invocation state is persisted.
Only one live document per installation is supported. Grant expansion, dynamic
Catalog, `continue`, cross-endpoint Mount removal/reassociation, active-tab coordination,
background synchronization/retries and delayed external Resource effects remain
outside this profile. Gate persistence belongs to Gate App.

Echo-D3: standalone startup owns installation identity and reports readiness
without Office registration. Office alone initiates iframe readiness/discovery.
Channel and installation evidence grant no authority; signed Trust/Mount approval
and retained relationship verification remain mandatory. Resource configuration
is independent of Office connection; Echo requires no external credentials.

## Initial Snapshot handoff

The browser completes an explicitly approved new relationship by handing off the initial signed Snapshot after Trust Acceptance. App persists the Core-produced Snapshot through existing RT storage before handoff. This enables later existing-mode reconnect without weakening the Core rejection of incomplete retained records. No additional approval, Wire message, background service or persistence store is introduced.
