# Standard Browser Desk Composition and Delivery

- Path: `ctx/docs/architecture/browser-composition.md`
- Changed: `20261209`

**Accepted direction:** A standard browser Desk hosts its PDE Runtime in one SharedWorker per origin and effective storage partition, with independent standalone Window or PWA presentations and hidden execution iframes. Its complete operational Desk runs in the browser. The Node.js delivery host only delivers its browser components; it owns no Desk Runtime, Person Session, Office communication or authoritative Desk state. This first-party composition refines the portable [Desk component](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/components/desk.md); independent interoperable implementations are not required to use TeqFW.

## Browser trust establishment

The [trust contract](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/contracts/trust-establishment.md#automatic-first-use-trust-for-bundled-browser-participants) owns deliberate Add Desk authority for establishment and re-establishment. Do not gate this action on removal-history classification or completeness. Preserve existing identities, keys, trust, attachment and Consumer state; enforce available identity pins and the applicable replacement rules, including automatic Gate route replacement after verified deliberate Add. Each owner commits and reports its own authority, and reconnect alone does not create trust. The SharedWorker remains a closed PDE component and Resource Adapter API remains unchanged. Coordinate Gate, Office and Desk artifacts against the same v2 attachment transcript and evidence contract; preserve existing data and exclude incompatible writers during any required schema change. The Resource Adapter API stays unchanged.
## Boundaries

The delivery host composes TeqFW Web, TeqCMS and TeqTmpl through their existing CLI and DI mechanisms. Web provides HTTP processing and asset delivery, CMS provides publication infrastructure, and Tmpl resolves, adapts, localizes and renders templates. All three are standard even when a Desk uses only a subset. They have no PDE authorization authority. Desk Web supplies browser installation custody, persistence, Runtime ownership, Office attachment, Wire, security and presentation integration through public interfaces; portable Core retains its decisions and stays independent of browser DOM, templates and specific Resource types. The Resource application composes those capabilities and owns its Resource navigation, UX, settings, application state, adapters, Resource protocols and behavior outside `/pde/*`. It must not implement Office protocols itself. Common experience and standard route semantics remain mandatory under [Desk experience](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/experience/desk.md). Desk Web supplies the common five pages, their structure, Policy editor and safe administration and diagnostic presentation. Hosts may adapt presentation using TeqTmpl while retaining shared functional behavior and authority.

## Loading and browser lifecycle

Public presentation and help are delivered as readable HTML without JavaScript, and remain available if PDE startup fails. Resource routes outside `/pde/` initialize only their own presentation and Resource-owned clients or workers as needed; they do not initialize or require PDE Runtime, Core, PDE storage, Office channels or PDE readiness. Resource startup and session lifecycle are independent of PDE.

PDE documents initialize or connect to the existing SharedWorker installation. Their accessible loading and failure states distinguish local Runtime readiness from Resource and remote availability. Standard route changes within a running PDE document use same-document SPA history; crossing the Resource/PDE boundary may replace the document. Teardown releases the departing document's own connection without deleting saved state or other bindings. Failure never creates a replacement installation or an alternate document-owned Runtime.

Office loads `/pde/connect` for new attachments and `/pde/monitor` for saved relationships in hidden execution iframes. Install the early connection bootstrap listener, initialize the PDE Runtime and Resource adapter endpoint, and respond when Runtime identity is available. These execution documents do not mount visible UI; presentation failure does not block attachment or execution. Resource-owned startup and coordination remain independent, and closing an iframe invalidates only its binding and executor.

## Composition and attachment

Attachment and execution follow the connection bootstrap and the originating iframe boundary described above.

## SharedWorker composition and capabilities

The interoperable security and routing boundary is defined in the [PDE browser Desk reference](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/browser-desk.md#sharedworker-composition-and-capabilities).

## Explicit installation reset

Follow the [PDE reset contract](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/browser-desk.md#explicit-installation-reset).

## SPA and PWA contract

Every standard browser Desk supports PWA installation. Standard route changes within a running PDE document retain that document and Runtime connection; crossing the Resource/PDE boundary may load a separate document. Direct PDE routes load the existing installation. Installability is required in browsers supporting installation: deliver a valid web app manifest with a stable application identity, Resource-first start URL outside `/pde/*` and a scope encompassing the Resource entry and standard routes without controlling unrelated applications, appropriate display metadata and appropriately sized icons, all accessible with correct MIME and CSP. Preserve an existing manifest ID when migrating an installed application. Browser and operating-system installation UI and support vary; do not claim universal availability or silently alter origin, effective storage partition or installation identity.

PWA lifecycle handles resumption, document termination and relaunch through existing persistent state, ownership and reconnection contracts. It must not imply an uninterrupted Runtime, persist live channels as authority or duplicate an owner. Service Workers can supply the browser capabilities actually needed for installability on a supported target or an explicitly selected caching/offline feature; they are required only when such a target or feature requires one. They do not keep Core, Office communication or Resource execution continuously alive. Offline Resource functionality and caching policy require a separate explicit scope; installability itself adds no offline Operation guarantee.

Acceptance: the delivered manifest and icons resolve within their intended scope and meet each declared supported browser's installation criteria; a Person can install using that browser's normal UI where supported. PDE navigation preserves applicable live channels within its document; after termination or relaunch, the existing installation and state are restored in the same effective partition without a concurrent owner, with reconnection following existing contracts. An unsupported installation UI or changed partition is reported honestly. These criteria do not require offline Resource behavior or a complete offline cache.

## Delivery integration

Use a package-owned `web` template resolved by TeqTmpl with its package identifier; applications can override it under `tmpl/adapt/<package>/web/` using the established resolver. Prefer rendering stable configured branding and locale variants once during startup, failing startup on a required render failure. Per-request rendering is justified only when request-dependent localization or other established CMS contract requires it; never include Person Session or Desk Runtime data. The host chooses supported locale and correct response variation when request selection is needed.

Each configured route has one authoritative rendered response. The host supplies public and Resource documents and composes Desk Web PDE documents through the existing TeqFW Web pipeline; TeqCMS and TeqTmpl provide default templates and host adaptations. Public pages contain useful server-rendered content rather than depending on a JavaScript loading shell. Derive CSP hashes for the import map and any inline bootstrap from the exact corresponding rendered bytes served, including each locale variant. Development and production enforce equivalent method, origin, frame-ancestor, MIME and CSP restrictions, allowing only the existing explicit development-origin differences. Configure CMS publication policy and handler order so explicit Desk document routes and asset namespaces are reserved, CMS publication routes remain reachable, and navigation fallback never converts missing modules, assets or unknown routes into HTML. Serve only approved browser assets with correct MIME types. The host selects compatible CMS preprocessors, template engine and publication policy explicitly before resolution; registration alone is not activation. Actual host integration must verify DI resolution, route precedence and adaptation against the installed package and release artifact.

## Shared page implementation contract

Desk Web owns one implementation of the following views across hosts; hosts supply bounded Resource identity, provider/version when available, Operation definitions, effects and prerequisites, never Resource executable UI under `/pde/*`.

- About: public PDE and Desk introduction and links to the common dashboard and Resource entry.
- Dashboard: common state, local Operation Catalog and navigation to Resource and administration.
- Connect: Desk address, Office relationship and available attachment status, with existing Add flow and scoped evidence.
- Settings: supported Office relationship removal, Gate trust inspection and approval/removal, Consumer Policy and Default Exposition where supported, installation inspection and explicit PDE reset. Preserve confirmation, owner availability and independent authority.
- Monitor: existing common installation, channel and invocation diagnostic presentation, observation window and truthful evidence; Resource-specific diagnostics remain on the host's route.

Inventory the corresponding existing host controls during extraction and move shared UI and functional logic to Desk Web once, consuming existing bounded capabilities; do not duplicate them in hosts or create new protocols, authorization or storage models. Keep Resource setup, session, data removal, Resource diagnostics and actions in the Resource application. Existing functionality and unavailable states are preserved; no new capability is implied.

TeqCMS/TeqTmpl resolve package `web` templates and host adaptations under `tmpl/adapt/@flancer32/pde-desk-app-web/web/`. As in Gate OAuth's localized leaves and layouts and Gate Star's adaptations, hosts can override leaves, partials and layouts through the existing resolver and localization fallback. Adaptation preserves controls, semantics, accessibility and shared executable logic.

Desk Web owns the neutral shared shell and semantic CSS defaults; an operator supplies locally served brand artwork and CSS values, and the Resource host supplies its application identity, navigation and Resource presentation. Use the existing template blocks and host adaptations and load local CSS overrides after shared defaults. Host delivery composes the Desk document handler ahead of CMS publication handlers and Web static delivery in the existing pipeline; explicit host asset mappings supply the operator assets. Preserve route precedence and early `document_head` bootstrap when adapting templates. These are existing composition boundaries, not a new dispatcher or presentation runtime.

Focused acceptance: verify public content and help without JavaScript, Resource pages with PDE startup unavailable and no PDE initialization outside `/pde/`, direct loading and refresh of all five PDE routes, navigation in both directions, and a shared administration or diagnostic observation with a controlled owner fixture. Verify Resource configuration stays outside `/pde/`, template adaptation and branding preserve shared controls, and manifest identity, installation and existing state remain unchanged. Qualify hidden iframe execution without a visible Desk tab. Delivery sequence is Desk Web and development Echo, human acceptance, then development Telegram; no production deployment or live Telegram writes. Capture mobile and desktop screenshots and architecture evidence at the Echo checkpoint.
