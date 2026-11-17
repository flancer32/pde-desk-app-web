# GitHub Actions

- Path: `.github/AGENTS.md`
- Template Version: `20261114`
- Changed: `20261117`

Inherit the root `AGENTS.md` and applicable project context, including verification requirements. Accepted project requirements and human instructions can strengthen or replace the default below.

By default, CI is a fast smoke boundary: use conditions actually available in CI to check that the essential project or package can be installed or built and that its key entry point starts or responds. Choose the smallest check that establishes the task's essential contract; expand coverage only when explicitly requested or required by accepted project requirements.

Keep deeper environment-dependent integration and product Happy Path verification in the appropriate local or advanced environment. Do not run every package's full suite by default or recreate the advanced environment in CI merely to run those checks. CI success is bounded evidence and does not establish full product conformity.
