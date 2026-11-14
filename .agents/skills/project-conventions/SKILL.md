---
name: project-conventions
description: Use for every task in the @flancer32/pde-desk-app-web repository.
---

# Project Conventions

Root AGENTS.md governs workflow, authorization, language and GitHub access. Read ctx/docs/ai-intro.md, the owning package documents and the canonical sources they link before editing. Inspect local skill entries and resolve symlinks before reading them. Root and ctx share one repository and one package history.

Use installed adsm-ctx for context, teqfw-platform for namespace source/test topology and teqfw-esm-validator for applicable ESM/type-map rules. Context documents local commands; canonical scope/risk selection determines when L0, full L1 and App group checks apply. No sibling source imports, speculative adapter catalog, automatic Invocation retry or DI security sandbox. Preserve unknown/unimplemented mechanisms explicitly.

Known network npm/git operations use require_escalated initially. Local inspections need no escalation. Review git diff --check and packed filenames before an authorized commit. Keep secrets and private context outside npm artifacts. Shared memory is flancer32/ai-memo, source flancer32/pde-desk-app-web; this does not authorize posting messages/issues. Cross-repository commit references use full GitHub URLs.

## Standards and Check Selection

Follow root standards/verification routing and [canonical verification policy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md). Prefer latest stable standards; record older negotiated revisions as compatibility. Use the local fast path and changed-owner tests; add direct consumer and minimal successful integration checks for affected boundaries, expanding by risk. Keep all security and deep suites available; never imply omitted coverage passed.

## First-party dependency policy

Follow the [canonical dependency policy](https://github.com/flancer32/pde-skill/blob/main/skills/pde-skill/references/implementation/verification-and-compatibility.md#development-dependencies): never track or generate npm lockfiles; declare every actively developed first-party PDE dependency as `github:flancer32/<repository>` without any ref, including overrides and transitive owners. CI and LIVE must resolve and verify a fresh remote-default-branch graph and fail on refresh or integration failure. Project `.npmrc` must set `package-lock=false` and `prefer-online=true`; preserve required settings. Never commit `file:` dependencies.
