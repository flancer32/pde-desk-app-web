# Implementation Boundary

- Path: `ctx/docs/architecture/overview.md`
- Changed: `20261029`

web/ owns UI/browser composition; lib/session.mjs and web/session.mjs select the same echoAdapter from lib/echo.mjs, supply explicit initialGrants (default [call], optionally empty) and compose Desk Core with RT identity. The shared adapter validates arguments and returns explicit Desk API outcomes. Browser asset paths remain unchanged. ./production-host and ./start provide Office-independent Node HTTP delivery; ./development-host is the separate Node-only fixture. Neither enters browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

Native ESM; application Composition Roots select capabilities explicitly. DI is not an isolation boundary. Public ./lib exports are ordinary ESM factory/capability boundaries, deliberately outside the namespace-addressed src/ component tree. Node delivery entries are separate public subpaths; never import them into a browser.

[Integration](integration.md) owns dependency policy; [decisions](decisions.md) owns limits.

Phase II.4.2: browser initialization restores IndexedDB installation identity
before opening the channel or creating Desk Core. The installation UUID replaces
any host-provided Desk UUID. The recovered non-extractable private key and public
JWK are injected into Core for every operational signature; Resource adapters
receive neither key nor storage. Storage errors stop initialization visibly.
Reload restores installation identity and independently validated established
Mount facts; fresh Core Session/replay state requires explicit Reconnect.
Node `./session` is an explicit verification fixture, with optional injected
identity capability; it does not claim browser storage persistence.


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
background synchronization/retries and delayed external Resource effects remain
outside this profile. Gate persistence belongs to Gate App.

## Production and development startup

User-directed production convention: main targets PDE v3; npm start delivers the browser
application through the reusable production host. npm run start:dev and explicit test/group
scripts own development configuration. Production serves the closed installed asset graph,
application/release metadata, appropriate MIME/CSP/nosniff and bounded SIGTERM shutdown.
Server configuration includes loopback host/port and public HTTPS origin only.
Browser installation startup needs no Office configuration. Office initiates
Hello/Ready from the iframe parent; RT pins its actual supported origin/window.
Identity discovery is independent of Trust. First transit supplies untrusted
routing claims; signed Hello supplies a proposed Gate key. Bounded qualification,
signature and context checks precede retained Mount loading and Core verification.
New key/Mount authority requires explicit approval. Legacy connection storage is
ignored; referrer has no authorization role. No Wire or Core contract changes.
Current CSP allows HTTPS embedding across independent providers. Channel source/origin and signed tuple checks retain their existing roles, but this broad policy does not protect Person approval from UI redress; the accepted target below adds an explicit sensitive-embedding prerequisite. One active document per installation remains.

## Initial Snapshot handoff

The browser completes an explicitly approved new relationship by handing off the initial signed Snapshot after Trust Acceptance. App persists the Core-produced Snapshot through existing RT storage before handoff. This enables later existing-mode reconnect without weakening the Core rejection of incomplete retained records. No additional approval, Wire message, background service or persistence store is introduced.

## Standard route composition and presentation — accepted target

Implement the [canonical route lifecycle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md#standard-browser-routes) and [Presentation Protocol v1](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/desk-presentation.md) in reusable Desk App. One composition root initializes storage/installation/Core/channel once outside route rendering. Direct paths and reload select the correct initial view; subsequent standard navigation uses the same document and history URL without reconstructing Core, Session, Mount or active Invocation coordination. Back/forward and local controls use the same router as Office commands. `/` redirects to `/about`, the Desk introduction with a link to `/dashboard`. The reusable host must allow the standard HTML paths explicitly, resolve modules from deep links correctly and continue refusing unknown assets.

App owns route policy, application/rejection, actual route/revision, current-document presentation token and state/result production. Compose the existing RT peer/channel boundary with a small namespace dispatcher through public capabilities: exact parent origin/Window/channel plus document freshness precede commands; presentation never enters Wire validation or Core. Reuse the canonical closed envelopes, request correlation, ordering, duplicate/stale handling and timeout semantics without creating a second protocol. Discovery must work before Trust/Mount and during Gate disconnect. A presentation failure must not tear down a valid Core/Session or interrupt Invocation processing. No router, view state or presentation message type belongs in Desk Core.

Compose compact connect/monitor/settings views and the full standalone dashboard with accessible focus/current-route labels and responsive controls. The structured contribution boundary supplies Resource content, Catalog descriptions, settings panels and monitoring detail. Shared state carries owner-provided status, provenance/time/window/certainty and explicit commands/results; subscriptions update visible views without restarting shared services. Route changes release view-only handlers, not the shared lifetime. Resource settings/credentials stay Resource-owned; Core owns identity/Trust/Mount Grants, Gate owns Operator Permissions. Unsupported owner capabilities render unavailable; do not parse DOM/status text, move shared controls or mutate stores to simulate them. Default monitoring excludes Payloads.

Route validation is not authorization. Apply the protocol's embedding threat model to all sensitive confirmation and protected settings data: current parent binding alone is insufficient under broad HTTPS embedding. Independent deployment/Person embedder trust policy and appropriate ancestor restriction are prerequisites for embedded sensitive approvals; otherwise withhold them and expose a nonsecret unavailable explanation. Retain explicit Person review and existing owner checks; do not introduce a routing Grant or substitute in-frame gestures for trustworthy UI. Standalone remains useful independently of Office/Gate, with partition identity limits on explicit recovery.

Current implementation includes the shared route router, Presentation receiver, current-document token and Resource contribution boundary in `web/router.mjs`, `web/presentation.mjs` and `web/application.mjs`. These mechanisms preserve the document across ordinary route changes. The remaining connectivity gap is the combined receiver's failure propagation described below. Bounded local metadata history is not complete authenticated Operator history. General Grant expansion, coordinated cross-endpoint removal, reset and multi-document coordination remain unsupported. This documentation audit changes no runtime behavior.

Settings presents validated local Mounts and a Person-confirmed removal action without requiring Office. The composition invalidates an active selected relationship before requesting unchanged-record deletion from Web RT. It reports local success and unconfirmed Gate state separately; already-started Resource effects may continue. One active document per installation remains the supported profile.

## Connectivity ownership — accepted correction

The canonical [browser protocol](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/browser.md), [Mount lifecycle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/contracts/desk-mount-lifecycle.md), and [Invocation contract](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/contracts/invocation-execution.md) own the lifecycle rules. Desk App composes their independent owners; it is not a shared connection recovery manager. Local identity discovery and presentation require no Gate association. Session establishment is a security interaction under retained trust or explicit new approval, never a consequence of SSE recovery.

Current implementation gap: the combined `web/desk.mjs` receiver routes Invocation verification, processing, signing and result forwarding failures into the same `reject()` path as handshake failure. That path invalidates both the local channel and Core Session and closes presentation. Split operation settlement from handshake/session failure handling. An ordinary failed Invocation, expired deadline or unavailable result handoff must preserve the channel, document, retained Mount and unrelated pending work. Genuine Session/identity failures require a separately justified, affected-boundary invalidation; they do not authorize destroying the document.

Document replacement and `pagehide` end the old document binding. Ordinary route changes retain it. A fresh binding must revalidate parent Window/origin/channel and document evidence; transport recovery must not clear installation identity or retained relationship records. The existing presentation receiver contains route failure as an unavailable result and must remain outside Core/Session invalidation.
