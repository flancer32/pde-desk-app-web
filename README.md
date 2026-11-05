# PDE Desk Web

Reusable current PDE v3 browser Desk application and runtime. The npm package is `@flancer32/pde-desk-web`; its Git history remains in `pde-desk-app-web`.

Browser composition injects public Wire/Core factories, adapters and runtime storage into `createDeskApplication`. Office attachment uses an explicitly configured parent origin and Person confirmation, then verifies fresh mutual Ed25519 proofs bound to the exact Office/Desk/communication tuple before durable binding and Core communication activation. Focused package tests verify selected proof, continuity, replay, replacement and close paths; they do not qualify deployed browser custody or a complete live vertical. Gate trust is approved locally and independently from the attachment. Resource developers consume Desk API contracts and supply their own application/resource/definition assets.

**Target State:** resolve Node delivery components through their owning DI namespace using the host's package registry. Browser bootstrap and asset delivery remain separate loading boundaries. The current manifest exposes runtime component entrypoints; update consumers rather than retaining them for compatibility.

The production host requires a strict HTTPS public origin and trusted ancestor configuration. Browser asset delivery supplies a closed asset map; routing and presentation are browser capabilities. The browser composition answers direct Office discovery and supports the closed Standard Desk Presentation Protocol v1 envelopes, including `deskId`, all five standard routes, navigation results and active-route observations. Presentation is independent of attachment and Gate connectivity and is not an Invocation preflight. No cross-component runtime imports, old Mount machinery or compatibility facades are provided.

Install current declared npm and GitHub dependencies with `npm install`; lockfiles are not retained. Run `npm test`, `npm run typecheck` and `teqfw-platform .`; `npm run check:imports` rejects static imports, re-exports and runtime dynamic imports throughout `src/`.

Authored implementation stays under `src/` and browser runtime `web/`. `src/{Assets,DevelopmentHost,ProductionHost,Start}.mjs` are Node-only DI components; delivery integration verifies their composition paths.
