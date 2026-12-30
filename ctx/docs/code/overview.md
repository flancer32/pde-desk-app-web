# Source and Public Consumption

- Path: `ctx/docs/code/overview.md`
- Template Version: `20260605`
- Changed: `20261230`

`src/Application.mjs` composes browser dependencies through DI; `src/Assets.mjs`, `DevelopmentHost.mjs` and `ProductionHost.mjs` provide Node delivery components. The Resource host renders the shared `tmpl/web/` document and injects Resource assets into the closed map. Node delivers the browser application and holds no Desk Runtime. There is no Desk Web CLI start command.

The target splits the application into a worker Runtime entry and a document presentation entry. The worker composes PDE Core, Wire and installation storage using resolvable module URLs; the PDE worker contains no Resource code or extension mechanism; each Office iframe supplies its own Resource Adapter endpoint, while documents own the Window bridge and Resource adapter; standalone documents own routing and presentation. The Desk owns Resource composition and coordination outside the PDE worker. Bootstrap requires Runtime readiness, independently of presentation, Office or Gate availability.

An application may expose `resourceLifecycle.start({view, logger})` for document-owned Resource initialization. Desk Web starts it for standalone and embedded documents, tracks the returned closeable handle with `createDocumentLifecycle()`, and does not await Resource readiness before PDE initialization or attachment. Applications without document-owned Resource state omit this optional entry point.

The worker holds the exclusive installation Web Lock and owns Core and Office ports. Document capabilities are asynchronous, scoped commands, queries and events. The document validates parent origin, Window and generation before transferring a MessagePort and metadata; the worker retains cryptographic proof, approval and authority decisions. A binding loss closes only that binding. See [integration](../architecture/integration.md#sharedworker-runtime-integration).

For Office attachment approval, the worker sends the originating document `{type: 'attachment-approval', requestId, office, desk, label, origin, fingerprint, continuity}`. The fingerprint is the colon-separated lowercase hex of the first eight bytes of SHA-256 over the UTF-8 encoding of the Office public JWK's `x` string; it is a display value, not the Wire thumbprint. The document displays that supplied value and responds on the same port with `{type: 'attachment-approval-result', requestId, approved}`. The worker retains the candidate public JWK; this approval message does not carry it. This internal exchange does not change F7 proof or its key validation.

`documentation-profile.json` maps the SPA browser documentation to this overview. A Resource owns its markup, assets, responsive design and route navigation. The shared document provides accessible loading and failure status, including a static JavaScript explanation; actual accessibility and browser layout remain subject to acceptance. PWA installability and lifecycle are pending.

## Shared presentation background

The common Desk presentation uses the assets `web/assets/img/bg-light.webp` and `web/assets/img/bg-dark.webp` as its default full-viewport backgrounds for the corresponding browser color schemes. Scale it to cover the viewport and keep it stationary relative to the viewport while content scrolls, including on mobile. Presentation surfaces allow the image to remain visible while preserving readable content and controls in both light and dark themes. A Desk may override the default through its existing presentation customization. Reuse the shared asset without creating copies.

## Standalone administration

Standalone administration connects to the owning Runtime and requires owner-side authorization; it does not depend on an Office opener or a trust relay.

## Settings lifecycle and administrative availability

Desk Web enforces standalone presentation eligibility for Gate-key approval, clean-install reset and Policy save. Clean-install reset invalidates affected connections and closes installation storage while retaining the lock until deletion completes; failure stays visible and fresh initialization is deliberate. Resource configuration and storage remain Resource-owned; route navigation grants no authority.

## Monitor implementation

No generic Monitor DOM is supplied. A Resource may use the bounded Runtime reader; live observations and Invocation history remain unavailable.

## Diagnostic applicability

Own the reusable browser Desk Writer and host-selected composition shared by documents, iframes and SharedWorker within the actual storage partition. Record worker startup, endpoints, channel lifecycle and safe causes; provide bounded local inspection/export and cleanup. Verify the partition boundary and failure isolation locally.

Follow the [first-party diagnostic strategy](https://github.com/flancer32/pde-skill/blob/main/ctx/docs/code/teqfw.md#diagnostic-logging) and [diagnostic acceptance](https://github.com/flancer32/pde-skill/blob/main/ctx/docs/code/verification-and-compatibility.md#distributed-diagnostic-acceptance); these define accepted targets, not proof of implementation.

Read the optional Office selector from the URL fragment as the initial standalone selection. Match Desk-owned attachment evidence; absent is normal and shows general Overview and evidence-supported Activity; Access offers deliberate selection before Office-scoped Policy work; malformed or unknown fails without broadening or mutating until explicit recovery. Deliberate Office switching updates the selection and its navigation context; authorization and mutation guards validate the actual target against current owner state. Preserve the current selection through PDE navigation and reload; do not support the old query selector. Execution uses the hidden `/pde/bridge` and existing bootstrap and proofs independently of standalone UI.
