# Apps Script API

The static frontend embeds the Apps Script /exec URL with `bridge` (a browser-generated UUID) and `origin` query parameters. The server accepts only the origin configured by the deployment owner. The resulting HTML service bridge delegates to `rpc`. An HTTP client may POST the same JSON to /exec and follow ContentService redirects. The browser first tries a text/plain POST without credentials. If blocked during sign-in, it can establish an iframe session instead. A plain GET provides a public service probe, and OAuth GET callbacks render a user-activated return link.

Every RPC envelope contains `success`, `data`, `error`, `errorCode`, and `serverTime` (ISO UTC). Send `{ operation, payload, token }`. The server ignores client-supplied user IDs on personal writes. Typing for domain objects and the adapter lives in `src/types/domain.ts` and `src/services/storage/adapter.ts`.

| Operation | Payload | Result |
|---|---|---|
| login.begin | invite, proof (SHA-256 of browser verifier) | Google consent URL |
| login.finish | ticket, verifier | Session token |
| login.exchange | code, state, verifier | Short-lived return ticket for the Pages callback flow |
| registration.status | — | Public boolean indicating whether a verified account can register without an invitation |
| session / me | — | Current user's public profile |
| logout | — | Revokes current session |
| workspace | optional challengeId, compact | Memberships, selected challenge, clock, own day records and summaries shared by consenting participants. Used by home, daily tracker and statistics. |
| challenge.active | optional challengeId | Challenge metadata and server clock |
| day | challengeId, date | Own activity records and reflection for an assigned day |
| statistics | challengeId | Own daily completion, rates, streaks and day counts |
| clock | challengeId | Server date, closing timestamp and server timestamp |
| progress.upsert | challengeId, date, activityId, value, status, expectedVersion, requestId (UUID) | Saved version and target snapshot |
| progress.batch | changes, 1–20 distinct progress records | Ordered per-record envelopes under one script lock and commit |
| reflection.upsert | challengeId, date, text, expectedVersion, requestId (UUID) | Saved text and version |
| profile.update | displayName, shareProgress, optional expectedShareProgress | Updated profile or a conflict if sharing changed |
| aggregate | challengeId | Consent-filtered summaries |
| admin.list | — | Users, challenges, template versions, invitations and memberships |
| admin.mutate | Typed discriminator: challenge, activity, user, membership, invite, revoke | Acknowledgement. Invite creation returns the plaintext code once. |

Errors include `AUTH`, `FORBIDDEN`, `NOT_FOUND`, `INVALID`, `DUPLICATE`, `DAY_LOCKED`, `CONFLICT`, `BUSY`, `RATE_LIMIT`, `INVITE_REQUIRED`, `INVITE_INVALID`, `CONFIG`, and `INTERNAL`. Browser transport errors are mapped to `NETWORK`.

Expected version is zero for a record that does not yet exist. Retry a transient request using the same UUID, version and payload. A conflicted request needs a fresh version and new UUID. A replay of an already committed request can return its receipt after midnight without modifying the sheet.


With `compact: true`, the workspace includes challenge-scoped `templates` once. The client selects the highest effective version per activity for each day, then excludes disabled versions. The server resolves eligible activities independently for every write. Older clients still receive expanded days.

A successful batch envelope confirms the commit. Inspect each receipt separately. Retry ambiguous requests with their original identifiers. Duplicate records in a worksheet block updates to those records until the owner resolves the duplication.
