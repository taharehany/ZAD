# Architecture

- Vue routes use hash history. The Pinia workspace store owns the authenticated workspace and current selection. Only the selected challenge ID is remembered in the tab for refresh.
- A typed adapter provides the same operations in the browser-only demonstration and Apps Script deployment.
- Apps Script owns Google OAuth, access control, consent enforcement, local-date authorization, and Sheets persistence. A supported HTML Service iframe relays RPC calls using mutually checked origins and a per-frame nonce.
- Changes are debounced and serialized per record. Nearby progress changes share a batch request, with independent receipts. Each draft retains its starting version even across refreshes. Versions protect against concurrent writers and request IDs make an ambiguous retry safe.
- Activity versions are effective-dated. New challenges default to 30 days and Africa/Cairo. Existing challenges may be revisited from the challenge selector.
- The service worker precaches the versioned static shell and serves its matching index until an update is accepted. Authenticated data and reflection drafts are kept in memory.
