# Development and Runtime

- Path: `ctx/docs/environment/overview.md`
- Template Version: `20260605`
- Changed: `20261105`

Node 24+, npm, installed adsm-ctx, teqfw-platform and teqfw-esm-validator. Explicit npm ci/bootstrap may fetch locked Git dependencies. Ordinary verification uses offline package installation from artifacts and installed dependency tarballs. No sibling checkout or GitHub request is required after installation.

Browser code uses only qualified platform capabilities; Node delivery uses npm start for production; npm run start:dev isolates test Office arguments. .env remains ignored and secret-free; packed artifacts exclude ctx/, .agents/ and tests. Real deployment/browser field behavior and clock drift require separate qualification.

Production: DELIVERY_ORIGIN is an exact HTTPS origin; DELIVERY_HOST defaults to 127.0.0.2,
DELIVERY_PORT to 4060. Use an HTTPS reverse proxy with loopback upstream Host.
No server-side Office, Account or Gate key is accepted by the production entrypoint.
Direct browser startup restores installation identity independently. Office iframe
readiness uses actual MessageEvent origin/source; no referrer or saved Office configuration is required.
Cross-site storage partitions and the one-document limit remain material restrictions.
