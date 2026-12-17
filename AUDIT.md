# ZAD · Baseline audit

Reviewed the existing Vue, Pinia, Google Apps Script and Sheets code, then exercised the built fictional workspace in Chromium. See the [verification results](PROGRESS.md).

## P0 · Critical

- The invitation input is commented out. Invite-only registration and joining another challenge are unreachable from the login form.
- The store drops visible drafts on rejected writes and clears the queue on session expiry. Reload, update or logout can lose private edits without warning. Reset also assigns the **same object** to five reactive dictionaries, mixing records after a reset.
- The queue reads the expected version at send time. An intervening refresh can let an older draft overwrite another tab's edit. Conflict retry can overwrite the server version without review.

## P1 · High

- On a 390px screen, 70 daily controls have a dimension below 40px. Ten checked items precede the first remaining one. Only the tiny box toggles. No immediate undo or persistent save feedback while scrolling. Numeric changes wait for blur.
- Challenge totals outrank today's next action. Demo home shows 32% and 42% with different denominators, then 79% in the shared summary. The latter can be stale after editing. Future and ineligible days appear as zeroes in parts of statistics and group views. Rounding may show 100% before completion.
- Selection is lost on reload. Visibility refresh overwrites settings inputs and can race a day rollover. Failed reconnect after midnight can leave yesterday displayed. Callback and admin denial need explicit recovery paths.
- Every changed activity acquires a separate global write lock. Each workspace includes repeated templates for every day. Rejected requests, ambiguous acknowledgements and duplicate sheet rows need safe handling. Keep server ownership, version, membership, consent, literal cell writes and local date checks intact.

## P2 · Medium

- Mobile tracker is 2,627px tall. Desktop and mobile repeat breadcrumb, date, avatar and instructional text. Calendar locks dominate the overview. Small headers, arbitrary category icons, long names and date controls need clearer RTL treatment.
- axe flags 18 invalid accessible labels on historical boolean markers. No meaningful route titles or scroll restoration. Theme toggle cycles through system without explaining it. Empty states, private drafts, sharing and completion rules lack contextual guidance.
- Chart.js accounts for most of the 164.39 kB statistics chunk. The shell precaches 559 kB of fonts, including legacy formats. Tailwind provides little beyond reset and visually hidden styles. The clock invalidates every second. Existing hash routing and lazy routes are useful.
- Script locks and literal Sheets writes are already present. Session tokens are tab-scoped, so the production origin must be trusted. No live endpoint, Google credentials or private spreadsheet were supplied. No live security, quota or CORS conclusions follow from local tests.

## P3 · Polish

- Flatten nested metrics and badges, retain IBM Plex Sans Arabic with natural tracking, soften surfaces, provide a distinct dark palette, and align calendar, form, focus and movement conventions. Improve the login handoff and installed shell's update state.
