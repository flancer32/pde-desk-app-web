# Desk Web URL allocations

- Path: `ctx/docs/architecture/url-allocation.md`
- Changed: `20261203`

Desk Web owns `/pde/about`, `/pde/dashboard`, `/pde/connect`, `/pde/settings` and `/pde/monitor`; `/pde/*` is reserved for standard PDE functionality. The host owns its Resource-first `/` and Resource routes outside that namespace. Existing `/pde/desk/*` delivery assets remain package-owned and must not expose server-only content. Unknown routes and missing assets never fall through to HTML. The trust launch keeps `/pde/settings` and its existing binding, proof and approval.

All direct routes and refreshes load the same application and installation; internal navigation uses SPA history without replacing the document. Preserve the existing manifest `id` and PWA identity while selecting a Resource-first start URL; expand the manifest scope as needed to cover the Resource entry and standard routes; do not control unrelated applications or promise cross-partition continuity or offline operation. Paths do not change authority or storage.
