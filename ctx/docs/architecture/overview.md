# Implementation Boundary

- Path: `ctx/docs/architecture/overview.md`
- Changed: `20261026`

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
Catalog, `continue`, general Mount removal/reassociation, active-tab coordination,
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
CSP allows HTTPS embedding across independent providers; channel source/origin, signed tuple
and Person approval checks retain authority. One active document per installation remains.

## Initial Snapshot handoff

The browser completes an explicitly approved new relationship by handing off the initial signed Snapshot after Trust Acceptance. App persists the Core-produced Snapshot through existing RT storage before handoff. This enables later existing-mode reconnect without weakening the Core rejection of incomplete retained records. No additional approval, Wire message, background service or persistence store is introduced.

## Standard route composition — accepted target

Implement the [canonical route contract](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md#standard-browser-routes) in reusable Desk App, with one application lifetime outside route rendering. The current client-initialized browser application remains the delivery model; path selection chooses presentation after shared installation initialization. Route transitions must not rerun the composition root. Shared route navigation, common status/diagnostics, connection approval/results, monitoring and supported administration composition belong here.

Use a compact common shell for embedded routes and the complete common summary plus application content for standalone use. Preserve accessible navigation, focus/current-route labels and responsive controls. Concrete applications supply structured Catalog descriptions, Resource panels, settings/commands and monitoring detail; they must not move shared DOM nodes or parse status text to integrate. The target integration boundary carries owner-provided state, evidence source/time/window/certainty and explicit commands/results. It is a presentation boundary, not a new authority store or protocol. Existing Core/RT capabilities remain authoritative; absent observations or mutations render unavailable. Payloads are excluded from default monitoring state.

Desk-local route controls can preserve the live document. An Office-driven replacement follows the canonical interruption/cleanup/reconnect rules; this package must not implement a speculative remote navigation message. Shared production delivery must explicitly allow the standard HTML paths and `/`, retain correct module resolution from deep links and continue refusing unknown assets.

Current gaps: `web/desk.mjs` provides a combined page rather than route composition; structured state/commands and reusable route-specific connection/monitor/settings surfaces are not yet public capabilities. `lib/production-host.mjs` performs exact asset lookup and does not supply standard deep links. Bounded local metadata history is an existing observation source, not complete authenticated Operator history. General Grant expansion, removal/reset and multi-document coordination remain unsupported. Route support requires implementation and browser/HTTP qualification; this context change implements none of it.
