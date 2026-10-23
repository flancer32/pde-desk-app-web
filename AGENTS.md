# pde-desk-app-web

Follow the workspace work budget when available. A task may span multiple PDE repositories: change affected contracts and consumers, verify their integration, and keep Git histories separate. Do not expand into unrelated repositories.

For code or design work, read `ctx/AGENTS.md` and task-relevant project context once; use `.agents/skills/project-conventions/SKILL.md` when present. Read navigation files only when needed. Canonical PDE meaning belongs to `pde-skill/skills/pde-skill/`; local behavior belongs to this repository's context. A Git-only task needs no product-context scan or tests.

Communicate in Russian; write code, comments, documentation, identifiers, and commits in English. Preserve local work and use safe fast-forwards. Explain added production dependencies. Commit and push only when authorized; publication needs separate authorization. Run `gh` with `sandbox_permissions: "require_escalated"`; never inspect credentials.

Select checks by changed responsibility and risk using `pde-skill/skills/pde-skill/references/implementation/verification-and-compatibility.md`. Capture deterministic output and inspect logs on failure. Local checks: `npm run verify:fast` (L0), `npm run verify` (L1); see `ctx/docs/code/testing.md` for deeper checks. Report commands, results, omitted coverage, and material risks.

Project boundary: Runtime namespace mappings exist only when declared in `package.json`.
