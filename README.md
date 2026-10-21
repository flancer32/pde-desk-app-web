# @flancer32/pde-desk-app-web

Browser Desk composition and presentation. Private, unpublished Apache-2.0 development package.

Native approval UI, harmless Echo composed through the approved Resource Adapter API and generic Desk Core Catalog, fixed complete Echo Definition and separate loopback development delivery.

web/ owns UI/browser composition; lib/session.mjs and web/session.mjs select the same echoAdapter from lib/echo.mjs, supply explicit initialGrants (default [call], optionally empty) and compose Desk Core with RT identity. The shared adapter validates arguments and returns explicit Desk API outcomes. Browser asset paths remain unchanged. ./development-host is a Node-only demo server, separate from browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

Install locked dependencies explicitly with npm ci (private GitHub access may be required). Run npm run verify for complete repository-local verification; no sibling checkout or remote-main freshness is needed after installation. App group commands have separate documented scopes.

Deferred: Dynamic Catalog changes, full Mount Grant lifecycle and subsequent Snapshot revision publication, advanced async effect/authorization coordination, durable identity/execution state, production Resource execution and independently deployable production administration/configuration; SDK v1 Echo is separate.

The canonical [package architecture](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/package-architecture.md) and [verification strategy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md) own first-party allocation. Local [context](ctx/docs/ai-intro.md) records concrete commands and limitations. PackageInfo is identity evidence only; no production readiness or complete PDE conformance is claimed.

Group Smoke includes two independent adapters through the installed public Core API. Group Full verifies fail-fast Definition validation and all signed execution outcomes; the browser demonstration remains the fixed harmless Echo profile. Follow the canonical [rapid-evolution principle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/concepts.md#intelligent-operation-and-rapid-evolution).

Concrete Desk applications may supply `applicationAssets` to `startDesk` from
`./development-host`: a closed Map of `/application.mjs`, `/resource.mjs` and
`/definition.mjs` to package-owned file URLs. The application entry exports
`adapters`, explicit `initialGrants`, and `qualifyDefinition`. Browser Session
composition selects these adapters and restores the persistent RT installation identity before creating fresh volatile Core state.
The application owns its complete Definitions and Resource implementation; it
receives no signing key. No global registry or dynamic installation is involved.
Node `./session` also accepts explicit adapters, retaining the Echo fixture default.

Phase II.4.2: browser initialization restores IndexedDB installation identity
before opening the channel or creating Desk Core. The installation UUID replaces
any host-provided Desk UUID. The recovered non-extractable private key and public
JWK are injected into Core for every operational signature; Resource adapters
receive neither key nor storage. Storage errors stop initialization visibly.
Reload restores installation identity and independently validated established
Mount facts; fresh Core Session/replay state requires explicit Reconnect.
Node `./session` is an explicit verification fixture, with optional injected
identity capability; it does not claim browser storage persistence.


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
