# Development and Runtime

- Path: `ctx/docs/environment/overview.md`
- Template Version: `20260605`
- Changed: `20261114`

Node 24+, npm, installed adsm-ctx, teqfw-platform and teqfw-esm-validator. CI resolves and verifies a fresh current graph without generating a lockfile; an existing installation alone does not establish freshness. Installed dependencies support ordinary offline verification.

Browser code uses the host-composed Web, CMS and Tmpl delivery stack. Desk Web provides delivery components, not a standalone `desk-web:start` command. A Resource host configures its origin, listener and exact trusted Office origins and supplies the document and closed application asset map. Packed artifacts exclude `ctx/`, `.agents/` and tests. Real deployment and browser behavior require separate qualification.

Direct browser startup restores installation identity independently. Office iframe
readiness uses actual MessageEvent origin/source; no referrer or saved Office configuration is required.
Cross-site storage partitions remain a material restriction. The SharedWorker, IndexedDB and Web Lock must be available in the actual shared effective partition; origin and browser profile alone do not prove continuity. PDE worker modules and dependencies of Resources selected for worker hosting must resolve without document import maps and satisfy deployed CSP; a Window-hosted Resource may use its own supported document environment. Separate partitions remain separate installations. Browser and deployment qualification remains required.
