# Development and Runtime

- Path: `ctx/docs/environment/overview.md`
- Template Version: `20260605`
- Changed: `20261231`

Node 24+, npm, installed adsm-ctx, teqfw-platform and teqfw-esm-validator support agent-owned verification. Local checks select relevant validators and package tests for each change. Installed dependencies support ordinary offline verification; make no current-remote dependency claim without a successful refresh.

Browser code uses the host-composed Web, CMS and Tmpl delivery stack. Desk Web provides delivery components, not a standalone `desk-web:start` command. A Resource host configures its origin, listener and exact trusted Office origins and supplies the document and closed application asset map. Packed artifacts exclude `ctx/`, `.agents/` and tests. Real deployment and browser behavior require separate qualification.

Same-site HTTPS `*.pde.network` is tested and accepted. Cross-site state synchronization is the Desk's responsibility; no PDE compensation or new qualification gate applies. The worker must resolve its modules independently of document import maps and satisfy deployed CSP.