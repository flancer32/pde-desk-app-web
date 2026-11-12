# Reusable Browser Desk

- Path: `ctx/docs/product/overview.md`
- Template Version: `20260702`
- Changed: `20261112`

This repository owns npm package `@flancer32/pde-desk-app-web`, combining the former Web Runtime and App responsibilities. It supplies browser custody/storage, explicitly approved Office MessageChannels, shared routes/presentation capabilities, local administration and reusable delivery. Resource application authors own their presentation, navigation and branding, and compose adapters and reusable capabilities through public interfaces. Desk remains useful without a running Gate or Office.

## Product Lifecycle and Documentation Map

A Resource application composes its adapters with Desk Web; a Person initializes the browser installation and makes local trust and attachment choices. Discovery and permitted execution use the portable Desk Core. Browser presentation, live channels and local authority are distinct, and the Desk remains useful without an active Gate or Office.

Accepted target: a Person manages Gate trust in standalone Desk administration in a separate tab. A bundled Office may propose its publishing Gate's HTTPS address; without one the Person enters an address. Desk loads the public identity, presents its origin, fingerprint and source link, and asks for approval before saving trust. Embedded Desk presentation remains available in the Office dashboard. The standalone tab and embedded view operate concurrently on the same Desk installation through its iframe-owned Core. The separate view requires that owner and its Office to remain available; the [integration](../architecture/integration.md) describes its lifecycle.

This overview defines product scope and exclusions. [Architecture](../architecture/overview.md) refines the engineering boundary; [environment](../environment/overview.md) and [code](../code/overview.md) describe runtime and implementation constraints. Canonical PDE semantics remain with their linked upstream owners.
