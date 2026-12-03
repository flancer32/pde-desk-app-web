# Desk Experience Scope

- Path: `ctx/docs/product/desk-experience.md`
- Changed: `20261113`

Desk presentation follows the browser's light or dark color preference, including changes while open, with readable controls and no separate theme selector. Resource applications own their own presentation and apply the same behavior.

The [canonical Desk experience](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md) remains the target. Desk retains local authority and a standalone experience. Office opens Desk pages in a separate tab; navigation and the optional Office selector do not authorize an Operation.

The local router supports `/pde/about`, `/pde/dashboard`, `/pde/connect`, `/pde/monitor` and `/pde/settings` in one initialized installation and Core. Resource UI can report identity, local configuration and failures through bounded capabilities without Invocation Payload history. An eligible UI offers local Gate key approval and Policy editing subject to its sensitive-action checks; a view checks its Runtime installation identity and actual storage partition. Attachment confirmation is allowed only within a deployment-approved embedding origin.

A Resource may present bounded local facts in Monitor. The capability is not a qualified feed of active work and recent Desk-confirmed results for Office Activity. This is an implementation gap: Office must label execution evidence unavailable until the Desk owner supplies it, rather than infer it from connection state. A Resource can expose local Gate trust and Policy editing, installation identity, and Office attachment confirmation using bounded capabilities; Core additionally exposes detach/access removal and Default Exposition editing for host-owned administration, but these capabilities do not expose every administrative command. F7 requires fresh proof of possession by both endpoints over the exact attachment tuple before publishing a new attachment or opening its Core communication. Scoped establishment and re-establishment are authorized by deliberate Add Desk in the bundled Browser Office; other initial paths require applicable Person approval; a matching surviving approved attachment reconnects without another Person confirmation. Deliberate Add Desk uses fresh authenticated proof and current relationship-state validation. Changed identity or key fails closed. Key continuity and channel revocation are described in [architecture](../architecture/overview.md). Standalone navigation is separate from hidden iframe bootstrap, attachment, Gate connection and Invocation. See [architecture](../architecture/overview.md).

The [presentation contexts](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md#browser-presentation-context) share the application model: the execution iframe runs without visible UI; Office-scoped standalone views show verified Office context; an unscoped standalone view shows relationships available to this installation. A channel's availability is not a Resource result.

## Administration and Runtime availability

Standalone administration uses bounded asynchronous capabilities of the SharedWorker Runtime. Outside deliberate automatic Add Desk, sensitive local changes require Person confirmation. A lost Runtime or attachment binding is visible and does not prove nonexecution or revoke saved relationships. Do not replay Invocations. SharedWorker, lock or initialization failure is visible; no document-owned Runtime is started.
