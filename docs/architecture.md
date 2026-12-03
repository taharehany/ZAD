# Architecture

- Vue routes use hash history. The Pinia workspace store owns the authenticated workspace and current selection.
- A typed adapter provides the same operations in the browser-only demonstration and Apps Script deployment.
- Apps Script owns Google OAuth, access control, consent enforcement, local-date authorization, and Sheets persistence. A supported HTML Service iframe relays RPC calls using mutually checked origins and a per-frame nonce.
- Individual changes are debounced and serialized per record. Versions protect against concurrent writers and request IDs make an ambiguous retry safe.
- Activity versions are effective-dated. New challenges default to 30 days and Africa/Cairo. Existing challenges may be revisited from the challenge selector.
- The service worker caches only the built static shell. Authenticated data and reflection drafts are kept in memory.
