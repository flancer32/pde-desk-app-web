# Development and Runtime

- Path: `ctx/docs/environment/overview.md`
- Template Version: `20260605`
- Changed: `20261109`

Node 24+, npm, installed adsm-ctx, teqfw-platform and teqfw-esm-validator. npm install resolves current declared npm and GitHub dependencies without a retained lockfile. Installed dependencies support ordinary offline verification.

Browser code uses only qualified platform capabilities; `npm start` runs the `desk-web:start` command through the TeqFW CLI for production delivery. .env remains ignored and secret-free; packed artifacts exclude ctx/, .agents/ and tests. Real deployment/browser field behavior and clock drift require separate qualification.

Production: CFG loads `PDE_DESK_WEB__ORIGIN` as an exact HTTPS origin, `PDE_DESK_WEB__HOST` defaults to 127.0.0.2, and `PDE_DESK_WEB__PORT` defaults to 4060. `PDE_DESK_WEB__TRUSTED_OFFICE_ORIGINS` is a JSON array of exact HTTPS Office origins, defaulting to `[]`. CLI loads the application-root `.env` and then process environment, with process environment taking precedence. Use an HTTPS reverse proxy with loopback upstream Host.
No server-side Office, Account or Gate key is accepted by the production entrypoint.
Direct browser startup restores installation identity independently. Office iframe
readiness uses actual MessageEvent origin/source; no referrer or saved Office configuration is required.
Cross-site storage partitions and the one-document limit remain material restrictions.
