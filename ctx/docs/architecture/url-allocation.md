# Desk Web URL allocations

- Path: `ctx/docs/architecture/url-allocation.md`
- Changed: `20261130`

A browser Desk delivers the same application at the five standard direct paths, preserving Runtime, installation, partition, Office channel and standalone Gate Trust semantics. The Trust launch opens `/pde/settings` with its existing fragment, binding, proof and approval. The host routes explicit documents and approved assets only; missing modules, assets and unknown routes must not return SPA HTML.

| Path | Ownership and behavior |
| --- | --- |
| `/` on a Desk-dedicated origin redirects to `/pde/about` | Shared-origin root is selected by the host, not by Desk. |
| `/pde/desk/*` | Desk Web browser delivery retains its public source restrictions; do not expose server-only content. |

## Host delivery details

A browser Desk delivers the same rendered document at all five direct paths, with same-document navigation and its existing Runtime, installation, partition, Office channel and standalone Gate Trust semantics. The Trust launch opens `/pde/settings` with its existing fragment, binding, proof and approval. Echo serves its manifest at `/own/manifest.webmanifest`, points to `/pde/about`, uses `/pde/` scope and links namespaced icons. Preserve an existing explicit manifest `id` (Echo currently uses `/`) so a URL move does not intentionally replace the installed app identity; an ID is not an HTTP ownership claim. The manifest scope includes the standard Desk routes, and can also encompass other `/pde/` paths on a shared origin; browser app-window capture is not an ownership or security boundary. Verify browser behavior for existing installations; no cross-partition identity continuity is promised. A Service Worker, if actually needed, must have a scope compatible with this namespace and not control unrelated applications. PWA installation adds no offline guarantee.

Presentation v2 is the current route exchange contract and Wire v4 is a separate protocol. URL paths do not change origin-based trust, Person Session, authorization, storage keys, identity or cryptographic evidence. Preserve the existing protocol endpoints and Consent behavior; review links in email, publication discovery and manifests as well as direct browser entry.

