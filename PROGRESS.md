# ZAD · Verification report

Completed the [audit](AUDIT.md), RTL design system, core and secondary views, persistence changes, reliability checks and screenshot review. GitHub Pages, Vue, Pinia, Apps Script and private Sheets remain in place. No deployment or live account changes were made.

## Product decisions

- Home opens unfinished activities when a day is underway. Keep the full list for corrections. At 390px the demo home shrank from 1,933 to 1,354px. Larger controls grew the complete list from 2,627 to 3,091px. Resume opens a 2,308px list with the next action first.
- Keep IBM Plex Sans Arabic. Load three local Arabic WOFF2 weights and use system fallback for other scripts. The charts now use labeled HTML bars and native progress indicators. Detailed summaries are opt-in, with initials instead of remote profile requests.
- Keep production drafts in memory. Preserve the observed record version, combine adjacent edits, require an explicit conflict choice and resume after login only for the same account. Closing or losing the tab can still lose offline edits. Closed-day drafts can be reviewed but cannot be applied to a new day.
- Removed the forced native config loader. Verified plain `pnpm dev`, tests, preview and build on Node 22.17.0 with pnpm 11.15.1. The CI workflow still targets Node 24.

## Measurements

Local Vite previews of optimized demo builds in Chromium 149.0.7827.55. Medians of three Lighthouse 12.8.2 simulated mobile loads per revision, 150 ms RTT, 1,638.4 Kbps throughput and 4× CPU slowdown. The initial audit's single 95 score was separate. The slowest revised LCP was 2.51 s.

| Metric | Original | Revised |
|---|---:|---:|
| Performance | 97 | 98 |
| Accessibility / best practices | 100 / 100 | 100 / 100 |
| First contentful paint | 1.86 s | 1.72 s |
| Largest contentful paint | 2.07 s | 2.08 s |
| Cumulative layout shift | 0.062 | 0 |
| Total blocking time | 64 ms | 32 ms |
| Production JS across all chunks | 347,257 B | 205,794 B |
| Production entry JS | 139.16 kB | 143.32 kB |
| Statistics route JS | 164.39 kB | 6.91 kB |
| Production CSS across all chunks | 50,793 B | 33,235 B |
| Packaged fonts | 559,248 B | 132,816 B |

Bundle sizes are uncompressed. Session and recovery support increased entry JS. Removing Chart.js, Tailwind and unused font formats reduced total assets. On an unthrottled 390×844 demo tracker, 20 emulated taps produced a maximum Event Timing duration of 32 ms in each version. Field INP and live API latency remain unmeasured.

## Checks

- ESLint, strict vue-tsc and production build passed. All 27 Vitest tests and 30 Playwright cases passed. The browser runs used the installed Chromium via `ZAD_CHROME`. Coverage includes invitation login, draft recovery, two-tab conflicts, offline midnight, history, filtering, keyboard activation, undo, sharing, administration and refresh.
- No horizontal overflow detected in either theme at 320, 360, 390, 430, 768, 1024, 1440 or 1920px. axe-core 4.14.1 scanned 64 final screen variants with WCAG A/AA and best-practice tags. The historical label failures were resolved and zero violations were reported. This does not certify accessibility or replace screen-reader testing.
- A disposable Chromium profile at a local `/ZAD/` path passed installability checks, both icon size checks, offline deep-link reload, a simulated service worker update, cache eviction and exclusion of OAuth parameters from the cache. The service worker caches static files only.
- Compared the original and revised screens at 1440×960 and 390×844. The review covered the workspace, history, five administration panels, login and local samples of both OAuth return states.

## Production handoff

The checkout contains no live endpoint or account credentials. Auth browser tests intercept Google and Apps Script requests. The integration tests run the real script source against simulated services. Deploy the script files together before updating Pages. Follow the [live smoke test](docs/deployment.md#live-smoke-test) with two accounts to verify OAuth redirects, popup recovery, consent, Sheets commits, quotas, date locks, and installation and updates on real devices. Read requests omit receipt columns but still scan relevant worksheets. Benchmark at production group size.
