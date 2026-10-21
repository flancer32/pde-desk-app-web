# @flancer32/pde-desk-app-web

Browser Desk composition and presentation. Private, unpublished Apache-2.0 development package.

Native approval UI, bounded harmless Echo composition, fixed Echo Definition and separate loopback development delivery.

web/ owns UI/browser composition; lib/session.mjs composes Desk Core, RT identity and the local Echo adapter. ./development-host is a Node-only demo server, separate from browser graphs. Echo has no authority or signing key. Browser codec is reused from Office RT Web as an explicit shared capability.

Install locked dependencies explicitly with npm ci (private GitHub access may be required). Run npm run verify for complete repository-local verification; no sibling checkout or remote-main freshness is needed after installation. App group commands have separate documented scopes.

Deferred: Generic adapter registration and independently deployable production administration/configuration; SDK v1 Echo is separate.

The canonical [package architecture](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/package-architecture.md) and [verification strategy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md) own first-party allocation. Local [context](ctx/docs/ai-intro.md) records concrete commands and limitations. PackageInfo is identity evidence only; no production readiness or complete PDE conformance is claimed.
