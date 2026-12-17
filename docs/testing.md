# Testing and limitations

Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, and `pnpm build`. The Playwright suite runs Chromium at desktop and mobile sizes. Install its browser with `pnpm exec playwright install chromium` or set `ZAD_CHROME` to the path of a compatible installed Chrome binary. Set `ZAD_SCREENSHOTS=1` to capture all routes in both themes.

The Apps Script tests execute the actual `.gs` sources with simulated Google services. They cover authorization, membership, invitation redemption, duplicate requests and stale versions, day locking, timezone boundaries, literal text writes, sharing, and preserved activity history. A second local Vite server on port 4174 runs the production adapter with intercepted Google and script requests for the auth test. Other browser tests use the fictional adapter, including network changes, checkbox and counter inputs, persistence, RTL geometry, and light and dark rendering. Use the [live deployment checklist](deployment.md#live-smoke-test) to validate actual OAuth, Apps Script framing, Sheets, and GitHub Pages.

- The service worker caches the application shell. Production session data, day records, and pending edits are held in the open tab. Keep the tab open to synchronize offline edits. On refresh while offline, production data requires reconnection. This avoids persisting private worship records or reflections on shared devices.
- The server rejects pending changes after the day closes. It may return a previously committed acknowledgement for an identical retry. A concurrent edit opens a review of local and saved values. Replacing the saved value requires an explicit choice. After midnight an uncommitted draft can still be reviewed and discarded in the original tab.
- Apps Script and Sheets are sized for small private groups. Reads are batched by worksheet and writes use a script-wide lock. For larger groups, review request latency, Google quotas, and spreadsheet size.
- A device date drives the isolated demo only. The production write check uses server time and the configured IANA timezone. The sample dataset represents a challenge that started 11 days before the demo was loaded.
- Browser review covers Chromium's desktop and mobile emulation. The deployed transport and install flow still need checks in the group's target browsers.


See [the measured results](../PROGRESS.md) for the performance and visual checks.
