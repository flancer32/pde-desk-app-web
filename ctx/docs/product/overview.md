# Reusable Browser Desk

- Path: `ctx/docs/product/overview.md`
- Template Version: `20260702`
- Changed: `20261126`

This repository owns npm package `@flancer32/pde-desk-app-web`. It supplies browser custody and storage, authenticated Office channels, standalone routing, safe administration capabilities and reusable delivery. Desk Web owns the common implementation, structure and behavior of all five standard PDE pages and their administration and diagnostics. A concrete Resource application owns its Resource-first entry, Resource presentation and branding outside `/pde/*`, and composes adapters through public interfaces. Hosts may adapt templates without changing shared behavior or authority. Desk remains useful without a running Gate or Office.

Person-facing Desk capabilities and applications follow the canonical [transparency invariant and checklist](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/authority.md#person-facing-transparency) and [common Desk experience](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md).

## Product Lifecycle and Documentation Map

A Resource application composes its adapters with Desk Web; a Person initializes the browser installation and makes local trust and attachment choices. Discovery and permitted execution use the portable Desk Core. Browser presentation, live channels and local authority are distinct, and the Desk remains useful without an active Gate or Office.

Desk Web provides an explicit standalone clean-install action. It removes only the PDE installation database and starts a new identity; Resource-owned storage remains independent. The Person must establish Office relationships, Gate trust and Consumer Access again.

Deliberate Add Desk in the bundled Browser Office establishes scoped Office and Gate trust without a separate approval. Other Gate trust administration is available in the standalone Desk tab. The Office uses a hidden execution iframe and opens standalone Desk pages separately, optionally selecting an Office by UUID. The selector grants no authority. The [integration](../architecture/integration.md) defines the Runtime and attachment boundaries.

This overview defines product scope and exclusions. [Architecture](../architecture/overview.md) refines the engineering boundary; [environment](../environment/overview.md) and [code](../code/overview.md) describe runtime and implementation constraints. Canonical PDE semantics remain with their linked upstream owners.
