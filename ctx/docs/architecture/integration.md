# Package Boundaries

- Path: `ctx/docs/architecture/integration.md`
- Template Version: `20260605`
- Changed: `20261126`

Desk supports standard standalone URLs and a hidden execution iframe. Follow the [connection bootstrap](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/browser.md#office-initiated-desk-connection-bootstrap): install the listener before asynchronous initialization, validate exact parent and origin, and return candidate identity after Runtime readiness independently of presentation. Automatic Add uses F7 v2 and current Gate proof; offline reconnect does not write authority. Standalone trust inspection uses owner state and does not require an Office opener or relay.

Browser paths use Desk Core, Wire and TeqFW DI; there is no Office Runtime dependency. Node delivery components resolve through their owning DI namespace, while genuine browser asset delivery has a separate loading boundary. Development host accepts only explicit loopback origins; production retains exact HTTPS configuration and ancestor restrictions. Resource-owned assets enter through a closed asset map. Coordinate consumers and tests with DI; do not retain public runtime component entrypoints for existing imports.

Resource applications may provide `presentation.settings` using the public Resource Presentation context. The host mounts that Resource view on its own Resource route outside `/pde/*` in each eligible browser presentation. Resource configuration, storage and execution remain application-owned and separate from Desk identity, authority and Policies; navigation adds no authorization. An embedded view and a standalone tab may have partitioned storage, so no shared-storage assumption is made.

## SharedWorker Runtime integration

Follow the [canonical composition and capability contract](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/browser-desk.md#sharedworker-composition-and-capabilities). The worker restores the same installation, holds its Web Lock, owns Core, PDE persistent state and authenticated Office ports, and coordinates Invocation. Desk tabs, windows and iframes with the same Desk origin, effective partition and matching worker identity connect to the same PDE Runtime as described in the [browser profile](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/browser.md#desk-installation-and-browser-storage). They share origin-scoped browser storage subject to the specific API and browser rules. Documents mount their own UI and communicate using scoped asynchronous commands, queries and events; no arbitrary Core or storage access crosses this boundary. Validate parent Window, exact origin and current generation before transferring each Office MessagePort and binding metadata; the worker performs existing F7 proofs, relationship validation, explicit approval routing and Core registration. Binding teardown is scoped and preserves saved authority. Runtime loss ends live channels; outcomes after possible dispatch or commit may be unknown and are never replayed automatically. Where a separate approval is required, no eligible approval surface means refusal or unavailability.

The PDE SharedWorker contains PDE infrastructure only, with no Resource modules, custom handlers, Extension API or generic Resource synchronization. For each Invocation the PDE Runtime checks the verified incoming Office Attachment, current communication binding and Policy, then dispatches once through a scoped correlated boundary to the Resource Adapter endpoint in that Office’s attached iframe. Two Offices have independent iframe Resource Execution Contexts and one PDE Runtime in a shared effective partition. Unavailable endpoint means unavailable; a lost result after possible dispatch is unknown. Never broadcast, reroute or replay. Routing stays internal to PDE and the public Adapter API, including ExecutionContext without officeId, remains unchanged. Each Desk owns Resource execution, state, clients, sessions and coordination, and may delegate work behind its iframe endpoint using its own mechanisms. Echo and Telegram resolve their own coordination during implementation. Verify delivery and authorized provider sessions in their applicable environments; same-site `*.pde.network` is accepted, and cross-site state synchronization belongs to the Desk.

## Target standalone Gate trust

The approved [offline reconnect protocol](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/interactions/desk-attachment.md#offline-reconnect-of-a-surviving-attachment) is a separate closed mode for a surviving Office attachment. Desk validates the exact parent origin and source, its saved Office identity/key and relationship revision, fresh role-separated proofs and current state at channel activation. Missing, removed, incomplete or changed pins fail without approval or authority writes; no Gate HTTP is required and no Gate trust or Consumer authority is created. A failed first-use v2 attempt never automatically downgrades.

The [F7 v2 browser messages](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/interactions/desk-attachment.md#f7-v2-browser-messages) define the exact pending challenge, publisher evidence, role proofs and independently confirmed Desk records.

For attachment, the Person's deliberate Add Desk supplies scoped establishment and re-establishment intent. Desk Web checks exact Office origin, parent, document generation and Office key continuity, verifies fresh Office proof and the independently verified Gate challenge bound to the same attempt, and commits its own attachment and Gate trust separately. Office verifies Desk proof and commits its own record; Gate verifies Desk proof and current Account/Office authority. After Office-local removal, deliberate Add replaces the selected relationship with a new one, not a restoration, even if Desk retained the old record while offline. Following fresh F7 proof, exact validated parent origin and serialized revision checks, replace only the selected Desk record with a fresh relationship revision and history generation, invalidate its old binding and callbacks, and bind a previously absent legacy origin; preserve existing independent Consumer Permissions and Policies, Resource data and other Office relationships. Replacement does not create, expand, copy or revive Consumer authority; each request remains subject to current independent Gate and Desk checks. A retained record is not new authority; conflicting saved origins, keys and identities fail closed under the canonical trust contract. Unavailable Desk or required Gate evidence leaves the new attempt unavailable or unconfirmed. Lost results remain uncertain and require owner-state inspection. No Presentation extension, arbitrary SharedWorker API or Resource Adapter change is authorized.

The F7 browser exchange uses a transferred MessagePort and the canonical v2 transcript for deliberate Add; offline reconnection uses its own transcript. Both bind fresh proofs to the current attempt. The Office validates the peer and publishes a channel only after confirmation and current-state checks. No private key crosses the boundary.

`pde.channel.close` only closes the matching channel/attempt; it does not invoke Core `detach` or revoke trust. Desk settings expose each Office origin, ID, public key and fingerprint and a deliberate revoke control. A bounded Desk-owned worker command verifies Person authority and the current attachment revision, calls Desk Core detach and reports only the owner-confirmed result. Office local removal can proceed offline.

## Integration Change Boundary

Record new architectural integrations explicitly before implementation and preserve the public contract and responsibility boundaries described above. Surface conflicts with [product scope](../product/overview.md) rather than silently expanding it.

## Desk documents across Office Account changes

Office Account teardown closes its scoped communication and removes its execution iframe. It does not delete Desk identity, trust, Policies or relationships, and does not by itself terminate the worker or other bindings. Fresh documents establish fresh verified attachment bindings. A dispatched Invocation with a lost result may be unknown; do not replay it.

## Application-owned presentation target

Desk Web owns the five standard standalone route presentations; the Resource owns its UI outside `/pde/*`. The execution iframe initializes its own Resource adapter without mounting presentation; it remains independent of UI success. Desk Web owns installation, bootstrap and Runtime. The Resource Adapter API remains unchanged.

## Settings capability and migration boundary

`web/capabilities.mjs` exposes bounded Runtime observations and standalone administration, including `readLocalInstallation`, `approveGateKey`, `saveLocalPolicy`, `resetDeskInstallation`, `mountResourceSettings` and `getAdminAvailability`. Observations include public installation and saved attachment/Gate summaries, aggregate Policy counts and adapter Operations; they do not disclose individual Policies, secrets, arbitrary Core or storage. Gate-key approval requires an independently verified public key and Person confirmation; local Policy save requires an eligible standalone presentation and Core validation. `resetDeskInstallation` requires Person confirmation, stops admission and invalidates affected connections, then closes and deletes installation storage while retaining the installation lock through successful deletion. Failure remains visible; fresh initialization is deliberate. Resource-owned databases remain independent. None of these routes or capabilities creates Consumer authorization.

Applications compose Resource controls outside `/pde/*` and may adapt the shared Consumer Policy editor presentation without replacing its behavior; Desk Web enforces the owner/context boundaries. `mountResourceSettings` invokes the Resource's `presentation.settings` with its container, document, Operation definitions and unavailable observations; successful mounting is once per document and a failed mount can be retried. Trust inspection reads owner-confirmed state. Eligible connected views use the scoped Runtime capabilities and the same authority checks.

## Monitor read boundary

Echo Monitor uses `readLocalInstallation()` and marks Session, Consumer and Invocation observations unavailable. Stored records do not prove live connectivity, and Operation definitions do not grant permission. This is not an Invocation history or general diagnostic snapshot.

## Loading and delivery target

The host renders Desk Web's packaged TeqTmpl loading document, optionally adapted by the Resource, and provides the bytes to the TeqFW Web pipeline. The loading owner reports startup and presentation failures and reveals a usable Resource after local readiness. CMS publication, explicit document routes and the closed asset map have separate boundaries. Focused tests cover selected delivery, capability and readiness paths; actual browser partition, lifecycle and LIVE behavior remain separately qualified.

## Consumer Policy and Discovery

Desk Web forwards authenticated Gate-signed Discovery and Invocation requests over the current Office attachment to Desk Core, and relays signed responses without changing their content. Desk Core initializes a missing Consumer relationship on the first valid request and owns and checks local Policy before execution. Consumer requests remain independent, including when an earlier Resource operation is unresolved. Policy edits do not generate synchronization messages or maintain a Gate catalog.

After Gate confirms Consumer deletion, the initiating Office may relay the scoped Gate-signed deletion notice over the current attachment. Desk verifies it and removes only the exact local relationship. An unavailable Desk does not block deletion; the Person removes its stale relationship manually later. A later valid permitted request can recreate a manually removed relationship from current Default Exposition; clearing Policy is the local Operation-denial action. There is no reconnect Consumer roster or automatic cleanup.

After a confirmed shared administration mutation, notify other eligible presentations to refresh their bounded owner-confirmed state, or deliver the confirmed projection. Reconnect refreshes current state. An unconfirmed result remains unknown; notification grants no authority.
