# Desk Web URL allocations

- Path: `ctx/docs/architecture/url-allocation.md`
- Changed: `20261211`

Desk Web provides the required `/pde/bridge` machine document and first-party administration at `/pde/access`, `/pde/connections`, `/pde/activity` and `/pde/installation`. The host owns Resource routes outside `/pde/`. Optional common pages, including `/`, `/settings/`, `/about/`, `/help/`, `/legal/` and `/contacts/`, can be adopted, adapted, replaced, renamed or omitted. Existing `/pde/desk/*` assets remain package-owned and must not expose server-only content. Unknown routes and missing assets never fall through to HTML.

All standard PDE direct routes and refreshes use the same installation. Standard route changes within a running PDE document use same-document SPA history; crossing the Resource/PDE boundary may load another document, and public or Resource routes never initialize PDE Runtime. Preserve the existing manifest `id` and PWA identity while selecting a Resource-first start URL; expand the manifest scope as needed to cover the Resource entry and standard routes; do not control unrelated applications or promise cross-partition continuity or offline operation. Paths do not change authority or storage.

Office opens `/pde/access#office=<current Office UUID>` as a separate tab without opener. The optional fragment initially selects only a matching Desk-owned attachment; absence permits selection from the installation and malformed or unknown values are reported without broadening scope or permitting mutation until explicit recovery selection. The Person can deliberately switch Office; reflect the current selection in PDE navigation and reload without treating the original fragment as an authority boundary. Query selector compatibility is not required. The Resource-first root is independent.
