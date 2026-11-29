# Reusable Browser Desk

- Path: `ctx/docs/product/overview.md`
- Template Version: `20260702`
- Changed: `20261126`

This repository owns npm package `@flancer32/pde-desk-app-web`, combining the former Web Runtime and App responsibilities. It supplies browser custody/storage, explicitly approved Office MessageChannels, routing and Presentation integration, safe administration capabilities and reusable delivery. A concrete Resource application owns its shell, navigation, branding and presentation, and composes adapters and reusable capabilities through public interfaces. Desk Web supplies an overridable universal Consumer Policy editor; applications may integrate or adapt it. Reusable Desk packages impose no Resource-specific UI or UX. Another application with entirely different Resource behavior and interface must be able to use this infrastructure without modifying it. Desk remains useful without a running Gate or Office.

Person-facing Desk capabilities and applications follow the canonical [transparency invariant and checklist](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/authority.md#person-facing-transparency) and [common Desk experience](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md).

## Product Lifecycle and Documentation Map

A Resource application composes its adapters with Desk Web; a Person initializes the browser installation and makes local trust and attachment choices. Discovery and permitted execution use the portable Desk Core. Browser presentation, live channels and local authority are distinct, and the Desk remains useful without an active Gate or Office.

Desk Web provides an explicit standalone clean-install action. It removes only the PDE installation database and starts a new identity; Resource-owned storage remains independent. The Person must establish Office relationships, Gate trust and Consumer Access again.

Accepted target: deliberate Add Desk in the bundled Browser Office establishes scoped initial Office and Gate trust without a separate approval. Other Gate trust journeys remain in standalone Desk administration in a separate tab. A bundled Office may propose its publishing Gate's HTTPS address; without one the Person enters an address. Desk loads the public identity, presents its origin, fingerprint and source link, and asks for approval before saving trust. Embedded Desk presentation remains available in the Office dashboard. The standalone tab and embedded view operate concurrently on the same Desk installation through its SharedWorker-owned Core. The dedicated trust view requires its original iframe binding and Office to remain available; the [integration](../architecture/integration.md) describes its lifecycle.

This overview defines product scope and exclusions. [Architecture](../architecture/overview.md) refines the engineering boundary; [environment](../environment/overview.md) and [code](../code/overview.md) describe runtime and implementation constraints. Canonical PDE semantics remain with their linked upstream owners.
