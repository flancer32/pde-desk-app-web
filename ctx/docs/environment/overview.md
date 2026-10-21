# Environment

- Path: `ctx/docs/environment/overview.md`
- Changed: `20261021`

Development requires Node.js >=24, npm and installed adsm-ctx, teqfw-platform and teqfw-esm-validator CLIs. Run npm ci to reproduce locked devDependencies.

Target: Browser/PWA application scaffold. No deployed process, server, browser bundle, credentials or external service is required for the scaffold tests. Node-based validation is not proof of browser compatibility.

.env is an ignored local empty file; .env.example documents that no configuration is consumed. Never commit secrets. npm artifacts are allowlisted and exclude ctx/ and .agents/.
