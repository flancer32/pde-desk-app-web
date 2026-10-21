# Development and Runtime

- Path: `ctx/docs/environment/overview.md`
- Changed: `20261021`

Node 24+, npm, installed adsm-ctx, teqfw-platform and teqfw-esm-validator. Explicit npm ci/bootstrap may fetch locked Git dependencies. Ordinary verification uses offline package installation from artifacts and installed dependency tarballs. No sibling checkout or GitHub request is required after installation.

Browser code uses only qualified platform capabilities; Node delivery is development-only. .env remains ignored and secret-free; packed artifacts exclude ctx/, .agents/ and tests. Production deployment, persistence and clock drift remain unqualified.
