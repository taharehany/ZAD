# Deployment

## Private spreadsheet and Apps Script

1. Create a new Google Spreadsheet. Keep General access set to Restricted and record the ID between `/d/` and `/edit` in its URL. Use the same Google account to create a **standalone** Apps Script project and copy `apps-script/Store.gs` into the editor.
2. In Apps Script Project Settings, add `SPREADSHEET_ID`. Before deploying, temporarily add `function runZadSpreadsheetSetup() { initializeSpreadsheet_(); }` at the end of `Store.gs`. Save, select `runZadSpreadsheetSetup` from the editor's function menu, click Run, and authorize spreadsheet access. Verify that the eight schema tabs exist, then remove the temporary wrapper and save. The initializer itself remains private.
3. Copy the remaining `.gs` and `.html` files into the standalone project. Enable the manifest in Project Settings and replace it with `appsscript.json`. Link the script to a standard Google Cloud project and enable the Google Sheets API there. Verify that the Apps Script editor lists the advanced Sheets service. Choose an internal audience for an eligible Workspace group, or add the private group's Google accounts as OAuth test users while testing an external app.
4. Deploy as a Web app that executes as the deployment owner and allows anonymous access. Copy the **/exec** URL. The anonymous entry point lets invitees access the login screen. Application data requires a valid session.
5. In Google Cloud, create an OAuth client of type **Web application** and register the exact Apps Script **/exec** URL as its authorized redirect URI. Leave **Authorized JavaScript origins** empty because Apps Script exchanges the authorization code server-side. The iframe bridge checks the origin separately using `FRONTEND_URL`. Keep the client secret in Apps Script only.
6. Set these Apps Script properties. Set the secret with at least 32 random bytes encoded as hex, for example using `openssl rand -hex 32`.

| Property | Value |
|---|---|
| SPREADSHEET_ID | The private spreadsheet ID |
| APP_SECRET | Random server-only hex secret |
| WEB_APP_URL | Exact web app /exec URL |
| FRONTEND_URL | Public HTTPS frontend base with trailing slash, e.g. `https://OWNER.github.io/REPO/` |
| OAUTH_CLIENT_ID | Google OAuth web client ID |
| OAUTH_CLIENT_SECRET | Google OAuth web client secret |
| BOOTSTRAP_ADMIN_EMAIL | Verified Gmail or managed Google Workspace account for the first admin |
| BOOTSTRAP_ADMIN_SUB | Optional exact Google subject to use for first admin bootstrap |
| OPEN_SIGNUP | Optional. Set to `true` to temporarily allow verified Google accounts to register without an invite once an active admin exists. Remove it or set it to `false` to require invites again. |
| OAUTH_RETURN_TO_FRONTEND | Optional. Set to `true` to use the exact `FRONTEND_URL` as the Google OAuth redirect after deploying the updated frontend and Apps Script. |

7. Open the deployed app with the bootstrap account once. Create the first challenge in **إدارة الرحلة**, generate an invitation, and share the code privately through your existing group channel. For maintenance, run `pruneExpiredSessions_` in the script editor or configure a time-driven trigger under the deployment owner.

For edits, update the existing Apps Script deployment to a new version so its registered redirect URL stays stable. Workspace domain restrictions may prevent anonymous web-app deployments, in which case a permitted deployment owner or organization policy change is required.

Once a version that supports `OPEN_SIGNUP` is deployed, change the property in **Project Settings → Script Properties** to open or close registration without redeploying. A signup without an invitation creates a participant account without challenge memberships. An admin can add that account from **إدارة الرحلة → المشاركون**. Turning off open signup leaves accounts and memberships in place.

If Google shows `403 access_denied` and says the app is in testing, open **Google Auth Platform → Audience → Test users** in the linked Cloud project. Verify that the exact Google account shown on the error screen is saved there, including the deployment owner for Apps Script authorization. Retry from the Apps Script editor using that account.

If the second account sees Google's “unable to open the file” page, retry from the ZAD home page in a fresh private window or a separate browser profile with only the participant's Google account. Apps Script does not support multiple simultaneous Google sign-ins in one browser session. If the error persists in isolation, record whether it happened before or after account selection and check Apps Script **Executions** for a corresponding request. Keep the production spreadsheet restricted. [Apps Script multi-account troubleshooting](https://developers.google.com/apps-script/guides/support/troubleshooting#issues_with_multiple_google_accounts)

If the failure happens after selecting a Google account, ZAD can return the browser directly to Pages and send the authorization code to Apps Script with Google cookies omitted. Add the exact `FRONTEND_URL` including its trailing slash to the existing OAuth client's **Authorized redirect URIs** and keep the existing `WEB_APP_URL` entry. Deploy both updated codebases before setting `OAUTH_RETURN_TO_FRONTEND=true` in Script Properties. Changing the property back to `false` restores the Apps Script return page for new sign-ins.

## GitHub Pages

1. In the repository's **Settings → Pages**, set Source to **GitHub Actions**. The workflow targets this repository's default branch, `master`. If that changes, update both branch references in `.github/workflows/pages.yml`.
2. Under **Settings → Secrets and variables → Actions → Variables**, create repository variable `VITE_APPS_SCRIPT_URL` with the Apps Script /exec URL. Set `FRONTEND_URL` above to the final Pages URL.
3. Push to `master` or run the workflow manually there. The build uses a relative base path and hash routing for repository Pages paths. The same build can run at a root domain if the configured frontend URL is updated to match.

### Replace the Apps Script deployment URL

1. Add the new `/exec` URL under **Authorized redirect URIs** for the existing Google OAuth web client. Keep the Pages redirect and the previous `/exec` entry during the transition.
2. Set `WEB_APP_URL` in Apps Script **Project Settings → Script Properties** to the new URL. Keep `FRONTEND_URL` pointed at the Pages site.
3. Set the repository variable `VITE_APPS_SCRIPT_URL` to the same new URL and run the Pages workflow on `master`. The frontend reads this value at build time. If you use a local production environment file, update its endpoint as well.

## Live smoke test

Deploy the updated Apps Script files together before publishing the frontend. Run these checks from the deployed Pages URL using browser profiles for two accounts.

1. Confirm the sign-in button opens Google and the return page brings you back to the same tab. Sign in with the bootstrap admin, create a challenge that starts today, and confirm that the current challenge and its timezone appear.
2. Register a participant via the invitation. Verify they can record a current-day activity and reflection, reload, and see the saved data. Confirm a past day is read-only and a future day is locked.
3. Confirm the initial participant profile shares nothing. Enable sharing and verify the other profile sees only the aggregate. Disable sharing and verify the card disappears on refresh.
4. Confirm a mobile browser can load the shell from its installed icon, and check browser developer tools for the service worker and cached static assets. Recheck sign-in with third-party cookies disabled on the browsers the group will use.
5. Confirm `workspace` returns the compact payload and a batch of two different activities commits once. Repeat an identical request to verify idempotency. In two tabs, edit one reflection and review the conflict. Confirm an opt-out cannot be reversed by saving an old profile.
6. Test session recovery with a pending draft, both callback routes, and popup restrictions. Verify connection loss around local midnight and deployment of a second shell while a save is pending.

Direct sessions use a text/plain POST and follow ContentService redirects. Verify CORS on the deployed origin, especially for the Pages OAuth callback. The Apps Script callback can also use an HTML Service iframe with explicit `postMessage` origins and `google.script.run`. See Google's documentation on [HTML Service restrictions](https://developers.google.com/apps-script/guides/html/restrictions), [HTML Service RPC](https://developers.google.com/apps-script/guides/html/reference/run), and [OAuth for web servers](https://developers.google.com/identity/protocols/oauth2/web-server).

## Production verification checklist

- [x] Review the local environment template, deployment workflow, and Apps Script configuration.
- [x] Spreadsheet created and General access set to Restricted (confirmed by owner).
- [x] The initializer created the eight schema tabs (confirmed by owner).
- [x] Standard Google Cloud project created and Google Sheets API enabled (confirmed by owner).
- [x] Google Auth consent configured with an External audience and the standard Cloud project linked to Apps Script (confirmed by owner).
- [x] Initial Apps Script web app deployed. An anonymous HTTPS probe returned HTTP 200 with the expected `CONFIG` response before Script Properties were configured.
- [x] Web OAuth client created with the deployed Apps Script callback URI and no JavaScript origins (confirmed by owner).
- [x] Production repository identified as `taharehany/ZAD`. The intended Pages URL is `https://taharehany.github.io/ZAD/`.
- [x] A fresh browser on the deployed Pages origin used the Apps Script bridge to open Google OAuth with the exact registered callback URI.
- [x] Complete the OAuth callback and establish an administrator session (owner reached the challenge creation form).
- [x] Script Properties saved. The live endpoint returned healthy, served bridge HTML for the intended origin, rejected an unrelated origin and an unauthenticated workspace read, and generated the exact registered OAuth callback in its authorization URL.
- [x] Pages source set to GitHub Actions (confirmed by owner).
- [x] Verify that GitHub Actions can read the public repository variable `VITE_APPS_SCRIPT_URL`. The production build succeeded after the variable was saved at repository level.
- [x] Verify a successful GitHub Actions deployment and the live Pages build. The deploy job passed and a fresh browser loaded the production login with HTTP 200. [Workflow run](https://github.com/taharehany/ZAD/actions/runs/47130502271)
- [ ] Create the first challenge and issue an invitation. The initial save failed in the browser before reaching Apps Script because a reactive form object could not cross the iframe bridge. Retest after deploying the JSON payload fix.
- [ ] Sign in independently as the invited user in a separate browser session.
- [ ] Record progress as both users and retrieve it from another device. Confirm the corresponding rows in Sheets.
- [ ] Confirm that the deployed Pages origin can read and write through the Apps Script bridge.
- [ ] Confirm that the server rejects past-day and future-day writes and applies the challenge timezone.
- [ ] Confirm that participants cannot run admin operations, read one another's private records, or write as another user. Verify sharing defaults and opt-in summaries.
