# Source and Public Consumption

- Path: `ctx/docs/code/overview.md`
- Template Version: `20260605`
- Changed: `20261128`

`src/Application.mjs` composes browser dependencies through DI; `src/Assets.mjs`, `DevelopmentHost.mjs` and `ProductionHost.mjs` provide Node delivery components. The Resource host renders the shared `tmpl/web/` document and injects Resource assets into the closed map. Node delivers the browser application and holds no Desk Runtime. There is no Desk Web CLI start command.

The target splits the application into a worker Runtime entry and a document presentation entry. The worker composes PDE Core, Wire and installation storage using resolvable module URLs; the PDE worker contains no Resource code or extension mechanism; each Office iframe supplies its own Resource Adapter endpoint, while the document owns early fragment clearing, Window bridge, routing and presentation. The Desk owns Resource composition and coordination outside the PDE worker. Readiness requires Runtime and local presentation readiness independently of Office or Gate availability.

The worker holds the exclusive installation Web Lock and owns Core and Office ports. Document capabilities are asynchronous, scoped commands, queries and events. The document validates parent origin, Window and generation before transferring a MessagePort and metadata; the worker retains cryptographic proof, approval and authority decisions. A binding loss closes only that binding. See [integration](../architecture/integration.md#sharedworker-runtime-integration).

For Office attachment approval, the worker sends the originating document `{type: 'attachment-approval', requestId, office, desk, label, origin, fingerprint, continuity}`. The fingerprint is the colon-separated lowercase hex of the first eight bytes of SHA-256 over the UTF-8 encoding of the Office public JWK's `x` string; it is a display value, not the Wire thumbprint. The document displays that supplied value and responds on the same port with `{type: 'attachment-approval-result', requestId, approved}`. The worker retains the candidate public JWK; this approval message does not carry it. This internal exchange does not change F7 proof or its key validation.

`documentation-profile.json` maps the SPA browser documentation to this overview. A Resource owns its markup, assets, responsive design and route navigation. The shared document provides accessible loading and failure status, including a static JavaScript explanation; actual accessibility and browser layout remain subject to acceptance. PWA installability and lifecycle are pending.

## Standalone Gate Trust View and implementation limits

The trust view does not open installation storage or create Core. The worker retains trust validation and commit; the view follows its bounded direct Desk-origin protocol. Browser opener and partition behavior require qualification.

## Settings lifecycle and administrative availability

Desk Web enforces standalone presentation eligibility for Gate-key approval, clean-install reset and Policy save, and embedded eligibility for Presentation reset. Clean-install reset invalidates all affected connections and closes installation storage, retaining the lock until current and obsolete Desk databases have been deleted successfully; failure stays visible and a fresh initialization is deliberate. Resource configuration and storage remain Resource-owned; route navigation grants no authority.

## Monitor implementation

No generic Monitor DOM is supplied. A Resource may use the bounded Runtime reader; live observations and Invocation history remain unavailable.
