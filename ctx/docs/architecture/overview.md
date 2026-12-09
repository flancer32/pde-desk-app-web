# Browser Composition

- Path: `ctx/docs/architecture/overview.md`
- Template Version: `20260702`
- Changed: `20261209`

Apply the canonical [owner-controlled threat governance](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/threat-governance.md).

The SharedWorker owns the PDE Runtime: IndexedDB installation custody, Core, keys, Trust, Policy, Invocation coordination and authenticated Office channels. Each document owns parent Window/origin validation, navigation and presentation. Portable Desk Core owns PDE decisions. The PDE SharedWorker is closed infrastructure containing PDE functionality only. Resource execution, configuration, session lifetime and coordination belong to each Desk outside that worker. Node delivery holds no PDE Runtime.

The Desk framework database is `pde-desk` with the partition-local owner lock `pde-desk:installation`; it holds the installation identity and Core state independently of Resource-owned storage. Core state version 5 is current; version 4 is upgraded with legacy-unknown history. The SharedWorker migration preserves current installation identity and data; it is not this explicit reset or the historical clean-install transition. A Person initiates a clean installation explicitly from an eligible standalone presentation: the PDE Runtime stops admission, invalidates all affected presentation, attachment and executor connections, and closes Core and database connections while retaining the installation lock through deletion of `pde-desk` and obsolete `pde-desk-v3`. Only successful deletion permits release and deliberate initialization of a new identity. A blocked or failed deletion remains visible without a competing owner or a false success. Resource-owned storage is not deleted. The new installation requires new attachment and trust; old Access and Policy confer no authority. See the [canonical transition](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/browser-desk.md#explicit-installation-reset). The SharedWorker owns Desk storage; the embedding Office does not.

Install the [bootstrap](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/protocols/browser.md#office-initiated-desk-connection-bootstrap) listener before asynchronous initialization; return the candidate Desk UUID only to the validated parent after Runtime readiness, independent of UI. Apply fresh F7 v2 proofs and identity pins for deliberate Add and distinct no-write offline reconnect for surviving attachments. Office hidden execution uses `/pde/connect` or `/pde/monitor`; standalone uses the same standard routes for UI.

## Architecture Boundary and Navigation

Architecture realizes the [product scope](../product/overview.md) without redefining it. Read [integration](integration.md) for contracts and ownership and [decisions](decisions.md) for durable choices and tradeoffs; [environment](../environment/overview.md) and [code](../code/overview.md) refine execution and implementation. Human direction and agent refinement use these documented boundaries. Surface product gaps and architectural drift instead of inventing product meaning.

## Desk lifecycle

The target browser installation startup establishes the local application, installation identity and state, Core and available Resource adapters before Person-facing administration, attachment or Consumer activity. Desk readiness is distinct from HTTP delivery, Office connectivity, authorization and individual Resource availability. Public presentation and Resource setup do not require PDE initialization. Office attachment/reconnection, Gate trust, Default Exposition and Policies, and monitoring are independent; attachment needs no prior Resource configuration and Resource setup needs no Office connection. These activities do not implicitly restart or recreate the installation. Browser storage partitions can contain independent installations and Resource configurations.

Rendering `/pde/settings` is not initialization. Desk Web starts the installation, Core and Resource adapters without invoking Resource configuration or mounting Resource settings. The Resource document owns its `presentation.settings` form and its rendering failures, independently of PDE Settings and Desk Runtime availability. Resource configuration and operation failures remain scoped to the Resource or Operation. The [canonical lifecycle](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/components/desk.md#initialization-and-independent-activities) owns the common rule.

## Runtime owner and views

The [canonical model](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/browser-desk.md#sharedworker-composition-and-capabilities) selects one SharedWorker Runtime per origin and effective storage partition. It holds the exclusive Web Lock before storage and Core initialization. PDE documents connect using bounded asynchronous capabilities; public and Resource documents outside `/pde/` do not start or connect to the PDE Runtime; no worker or lock means visible failure without a document Runtime fallback. Each Office binding is scoped to its validated document generation; one presentation or binding loss does not itself end another. Worker loss ends live channels, not persistent identity or relationships. Simultaneous Office routing requires separate implementation and qualification.

## Standard browser Desk target

The canonical [browser Desk composition](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/browser-desk.md) makes the Node host delivery-only and selects TeqFW Web, TeqCMS and TeqTmpl for every standard Desk. Desk Web owns PDE browser composition and common standard page structure and behavior. Resource applications own public and Resource presentation outside `/pde/`. Shared templates and styles provide complete defaults adaptable by the host. The host serves explicit routes, with useful public content available without JavaScript. Preserve the existing owner, partition, security and attachment contracts when separating mechanisms from presentation.
