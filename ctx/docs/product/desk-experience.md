# Reusable Desk Experience Scope

- Path: `ctx/docs/product/desk-experience.md`
- Changed: `20261023`

The canonical [Common Desk experience](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md) owns the Person-facing requirements shared by independent Desks. This package owns reusable browser presentation and composition for those requirements; it does not own any Resource-specific operation description or credential workflow.

The reusable dashboard is the first layer of every Desk and must work when the application is opened directly. It must consume structured, owner-provided state and commands for installation, connection, Gate trust, Mounts, Grants, Snapshot publication, active Invocations and available completed-Invocation history. It must distinguish a stored Mount, live authenticated Session and transport connection. It must label an empty or expired observation window so it cannot be mistaken for proof that no Operation ever ran. It must preserve provenance and certainty, including local commit, Office handoff and Gate acceptance as separate observations. It should provide distinct first-use and return-use states, inspectable diagnostics, small-screen access and understandable management actions. Resource applications supply their Operation Catalog descriptions, Resource setup and About content.

Reset is a capability gap, not an existing UI action. Desk App may offer only reset scopes that Desk Core, Runtime and Resource owners can execute and report safely. It must not delete browser stores directly to simulate remote removal or imply that Gate records are gone. The existing `Revoke call` control is narrower than general Grant management or reset.

Current browser presentation in `web/desk.mjs` and `web/desk.html` now includes a reusable overview for direct opening: installation readiness, current page channel and known Mount, running request processing, and the last 20 completed requests observed in this page. It stores no Payload or persistent history. It cannot enumerate stored Mounts without a live tuple or show earlier Invocations after reload. The structured state/command boundary, durable owner-provided observation, generalized relationship management and reset flow remain future package work. Echo-specific DOM rearrangement does not establish a reusable API.
