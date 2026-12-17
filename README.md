# زَاد | ZAD

Arabic-first worship and good-deeds tracking for private groups. Participants keep a private daily log and can opt in to sharing summary progress. Completion reflects the activities tracked in the app.

## Run locally

Use Node.js 22.17 or Node.js 24 (CI) and pnpm 11.15.1.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The development server starts in demo mode until a production endpoint or explicit mode is configured. The demo uses fictional participants and stores its sample data in the browser. Create a demo-only static build with `VITE_MODE=demo pnpm build`. The ordinary build is in production mode and requires an Apps Script deployment to sign in.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
```

## Configure production

1. Set up a private spreadsheet and standalone Apps Script deployment using the [deployment guide](docs/deployment.md).
2. Configure the public Apps Script URL as the GitHub Actions repository variable `VITE_APPS_SCRIPT_URL`.
3. Deploy the repository with the GitHub Pages workflow and run the live smoke test in the deployment guide.

See the [architecture](docs/architecture.md), [data schema](docs/schema.md), [API](docs/api.md), [authentication and security](docs/security.md), and [testing and limitations](docs/testing.md).
