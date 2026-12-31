# Shehara-job-search

## Fieldwork

A private workspace for an Australian town planning job search. Fieldwork checks the wording of each role for an explicit sponsorship offer, helps a graduate assemble evidence and drafts, and tracks the results of applications and networking.

The public repository uses a fictional candidate. It contains no working sign-in credentials, live database or applicant files.

## Local preview

Use Node 22 on Linux x86-64, npm, Bash and OpenSSL. Run as a regular user. The local launcher uses embedded PostgreSQL 18 on loopback port 55435. Keep ports 3415–3417 available.

```sh
npm ci
npm run local
```

Open `.local/open.html` in your browser and follow the link to http://127.0.0.1:3415. Keep this file private. It contains a local administrator sign-in key. You can also paste PREVIEW_KEY from .env at the sign-in screen. Try practice mode for example applications, simulated approval and a mock interview. Return to the real feed before testing releases. The scanner runs while the worker and computer are on. A new installation creates .env and .local/pg. Do not delete or overwrite the key or database.

Preview uses its own encrypted workspace and a single local test identity. It cannot send Outlook mail. Account edits in preview are for testing. Live accounts must be configured separately.

## Using Fieldwork

The first sign-in on each browser opens a guided tour for that member. Use **Topics** to jump to a section or **Skip tour** to enter immediately. The examples are simulated. Select **Take tour** in the top bar (the question mark on mobile) to replay it. Clearing site storage resets this choice.

Select **Run full search** on Overview or Job feed to queue a scan of the configured job sources, watched employers and event calendars. The button is available to editors and approvers outside practice mode. The local worker must be running. In shared mode it may take up to 30 minutes to pick up a request. This saves drafts and event leads without submitting applications or registering for events.

**Job feed → Daily picks** targets 20 Australian town planning vacancies per Melbourne day. Best match prioritises explicit sponsorship offers, then unconfirmed roles and finally ads ruling sponsorship out. Within each group, graduate and junior jobs rank above senior roles. Newly discovered listings fill the shortlist first. When fewer than 20 are found, earlier matches with an open deadline or a recent undated listing can appear with the original discovery date. The count of new jobs excludes those earlier matches. **Active** includes expressions of interest, which do not count towards the daily target. Check eligibility, closing dates and sponsorship directly with the employer. The search cannot guarantee a minimum number of real openings.

## Application workflow

- Open **Job feed** or import an original listing by URL or pasted text. Include an Australian location, the job title, employer and the unmodified advertisement. Check the closing date. Matching is conservative and can miss valid ads or misunderstand wording. Verify the source before applying.
- **Review queue** provides an editable résumé, cover letter, criteria, work samples, screening answers, email and check results. Compare the fit score to the actual role requirements. Scores do not predict interviews or verify visa eligibility.
- **Profile & portfolio** provides three résumé exports and a project portfolio. Rebuild existing drafts after changing the profile. Edits invalidate approvals. Store only material the candidate is authorised to use.
- **Applications** supports manual outcome tracking, follow-up prompts and mock interview practice. An Accepted status means Microsoft or Nylas acknowledged the request. Check Sent Items for delivery issues. Check receipt means the result was uncertain. Do not retry until you verify the mailbox. The app does not read replies.
- **Networking** lists upcoming Melbourne or Victorian online events from PIA, VPELA and UDIA Victoria. Save events, export calendar files and record contacts. Additional organisers can be added as individual events. Distances are user-entered.
- **Insights** separates early results from applications at least 28 days old. Compare groups with sufficient volume before changing strategy.

## Private setup

1. npm ci creates the ignored file `src/lib/personal.ts` from `templates/personal.ts` if it does not exist. Replace the three placeholder addresses with distinct lowercase accounts. Use a Google account for the administrator and a personal Microsoft mailbox for the candidate. Replace the fictional name, education, location, résumé builder and all four project examples. Their order is site analysis, housing policy, strategic report and design documentation.
2. Keep personal.ts, .env, .local, .next and document exports private. Back up the database, APP_KEY and personal.ts separately in encrypted storage. The server stores workspace contents and OAuth tokens in an authenticated encrypted record in PostgreSQL. The operator has access to the keys. This app is for one trusted team sharing a single candidate profile.
3. Set APP_ORIGIN to the exact origin without a trailing slash. Register Google and Microsoft OAuth web redirects ending in `/api/auth/google` and `/api/auth/microsoft`. Set GOOGLE_ID, GOOGLE_SECRET, MS_ID and MS_SECRET. Allow personal accounts in the Microsoft registration. Use LOCAL_PREVIEW=0 and HTTPS for a hosted instance. Never expose preview to a network.
4. In **Accounts**, the administrator can allow or revoke addresses, set Viewer, Editor or Approver, and grant a separate release permission. Google sign-in accepts verified Gmail or Workspace identities. Microsoft sign-in uses a personal Outlook, Live or Hotmail address. Initial sign-in binds the provider subject. Access changes invalidate old sessions. Viewer means read access to the candidate and documents, plus posting suggestions. Editors can prepare applications. The owner and administrator identities are reserved.
5. The candidate verifies work conditions and expiry, connects their mailbox in Settings and explicitly delegates approval in Accounts. A delegated approver can send individually approved revisions from that mailbox. The administrator has no automatic send permission. Sending also requires ENABLE_SEND=1, a seven-day live workspace trial, a current approval from the person sending and a separate send action. Use the advertised recipient only.
6. For portals that allow form assistance, run `npm run extension` and load the extension directory unpacked in Chrome or Edge. Copy prefill in Review, paste it into the extension on the same hostname and check the highlighted fields. Complete remaining questions, documents, consent and submission manually. Do not automate restricted portals.

## Outlook through Nylas

1. Set up Microsoft sign-in as above. Nylas authorises mailbox access separately from workspace sign-in. Keep ENABLE_SEND=0 during setup. Preview can verify the integration but cannot connect a mailbox or send.
2. Use a dedicated [Nylas application](https://developer.nylas.com/docs/v3/getting-started/dashboard/). Set NYLAS_CLIENT_ID, NYLAS_API_KEY and NYLAS_REGION (`us` or `eu`) in the private server environment. Register `APP_ORIGIN/api/nylas/callback` as a web callback, for example `http://127.0.0.1:3415/api/nylas/callback` for loopback testing. Use HTTPS on a hosted site. Restart and choose **Settings → Check Nylas setup** as the owner or administrator. This checks application configuration without reading or sending messages.
3. The [Microsoft connector](https://developer.nylas.com/docs/cookbook/use-cases/build/microsoft-oauth-scopes/) needs Mail.ReadWrite and Mail.Send. Nylas receives access to the mailbox and processes the approved documents. Review the consent screen. Use direct Microsoft delivery if these permissions are too broad.
4. In the live workspace the signed-in candidate chooses **Settings → Connect Outlook via Nylas** and consents with the exact candidate account. A mismatch is rejected. Remove any unintended grants in Nylas. Only the encrypted workspace holds the grant ID. The API key can access accounts in its application. Rotate it immediately if exposed.
5. Choose a single sending connection. Disconnecting Nylas disables sending immediately and revokes the grant. Retry a pending disconnection if necessary. Changing the connection clears pending approvals. The send button requires approval of that revision by the same user. An uncertain outcome never triggers an automatic retry or another provider. Nylas messages are limited to 3 MB including base64 attachments.

## Sources and optional providers

The worker schedules 31 consecutive mornings at **6 am Australia/Melbourne** using pg-boss. The first morning is the next 6 am after initial setup. The workspace stores the start and end dates, so restarts do not extend the schedule. After the last morning automatic scanning pauses. Manual scans remain available. Settings shows the dates and query budget.

Keep the computer awake and connected for on-time scans. If the worker starts later on a scheduled day it catches up that morning’s scan once. It skips earlier missed days. The local launcher supervises the web app and worker together. A service manager can restart the launcher if either exits.

- `node --import tsx src/worker.ts --dry-run` checks live sources and generates draft previews in memory. Add `--preview-links` for an optional summary with up to 20 job and 20 event links. Keep this output private. It records API usage but does not modify the feed, queue, calendar, schedule or applications. It skips AI writing and cannot send mail.
- `node --import tsx src/worker.ts --once` runs a manual scan and saves any new matches. The app's manual refresh uses the same search pipeline.

The included adapters cover Australian council job directories, planning recruitment listings, selected SmartRecruiters employers, PIA, VPELA and UDIA Victoria. Employers accepts permitted public career page URLs, or JSON listings from api.lever.co, api.ashbyhq.com and boards-api.greenhouse.io. Check publisher terms before use. The importer does not log in to job boards, defeat access controls or guarantee exhaustive coverage. If a site blocks extraction, paste an authorised copy. Empty feed days are normal.

SERPAPI_KEY enables [Australian Google Search through SerpApi](https://serpapi.com/search-api). The dedicated Google Jobs engine does not accept the Australian country code. Fieldwork checks eligible original pages for explicit sponsorship and ignores claims in result snippets. It also checks any structured listings returned with the results. Confirm the original advertisement, deadline and work conditions before approval.

The schedule reserves eight distinct queries per morning, up to 248 searches. Manual and dry runs can use spare capacity only, with a rolling 250-request limit over 31 days per workspace. Failed attempts also consume a local slot. The limit does not track other applications or workspaces using the same key. Check the account dashboard and keep the key private in .env. Restart the web app and worker after changing credentials.

Open **Settings → Scan history → Latest scan breakdown** to see per-source results, excluded links and rejection reasons. The single-run command prints the breakdown too. Page failures can include unavailable listings, publisher restrictions or an unreadable site policy. One inaccessible source does not block the others.

BRAVE_KEY enables up to four additional searches per scan, capped at 25 queries per Melbourne day. While the scheduled run is pending, manual and dry runs reserve its four queries. Search results are transient. CF_ACCOUNT and CF_TOKEN enable optional Workers AI writing and independent review after candidate consent. AI_DAILY_LIMIT defaults to 12 requests. CF_UPGRADES=1 separately allows unsupported suggestion text to be sent to Workers AI to match supported settings. Avoid personal information in suggestions. Leave keys unset for local templates and no paid provider calls. Request limits are not billing guarantees. Enforce free-tier limits with each provider.

## Production releases

In the hosted Suggestions drawer, a member with Deploy updates access can choose **Build with AI**. Workers AI receives the selected idea and the current public dashboard settings. The release manager reviews the resulting settings before choosing **Test & auto-deploy**. Only the published labels, filters and dashboard settings go into the public repository. Keep personal details out of suggestions and check the labels before publishing.

Try “Count my saved jobs offering sponsorship” or “Group open Melbourne roles with a fit score above 80 by employer”. The builder supports lists, counts, employer breakdowns, combined job filters, and the dashboard settings below. Requests requiring new integrations or changes to application logic need a developer.

Set RELEASE_AI_ACCOUNT and RELEASE_AI_TOKEN for Workers AI in production. The shared daily AI quota applies. Explicit title exclusions such as “Hide jobs with manager in the title” use a built-in whole-word rule for the active feed and daily picks. Saved jobs, drafts, and sent applications stay accessible.

Use Vercel Git integration with system environment variables enabled. On the shared worker, RELEASE_DISPATCH=1 enables a one-minute check of a cached queue signal. When a new release is pending the worker verifies it in the shared database and starts the workflow with the local GitHub CLI. Sign in to gh with workflow access for the configured repository. The GitHub schedule also requests a queue check every five minutes. GitHub can delay scheduled runs. **Actions → Dashboard release → Run workflow** on main checks the queue manually. The app verifies the workflow identity and permissions before handing out a job and before publishing.

GitHub Actions validates the settings, generates the panel rules, runs tests, type checks and a production build, then pushes the two dashboard files to main. Vercel deploys automatically. Live status requires the production URL to serve the expected commit and configuration. **Version history → Restore** publishes the selected dashboard in a fresh commit with the same checks. This restores the entire dashboard configuration, preserving unrelated code, applications and account data. A failed deployment can leave a commit on main. Check the linked build log and correct the failed deployment before retrying.

## Standalone local releases

Any member can post in Suggestions. Authorised release managers can choose Implement, inspect the proposed TypeScript and preference changes, then choose Test & deploy. Try “Show Melbourne jobs with at least 80% fit”, “Add a follow-up panel” or “Use a blue accent”. The runner supports saved, follow-up, deadline, interview and location/fit panels, density, colour, dashboard headings, section visibility and default ordering. Unsupported requests need developer review.

The runner validates a fixed schema, generates dashboard code, runs tests, builds a separate Next.js instance and checks its health before moving traffic. It rechecks permissions before activation. Reload to see the update. Rollback rebuilds the previous dashboard. The runner updates the working tree locally. It never pushes to GitHub or runs commands supplied by chat. Review local changes before committing. The Docker web container keeps releases in its writable layer until recreation. Preserve these files outside the container before replacing it.

## Vercel with a local search worker

Deploy the GitHub project as Next.js on Node 22. The production web app and the local worker can share one encrypted PostgreSQL record. The local PostgreSQL instance continues to hold pg-boss scheduling, practice data and the original workspace snapshot. No public database port or reverse tunnel is needed.

- Connect a hosted PostgreSQL database to Production only. Set DATABASE_URL in Vercel and WORKSPACE_DATABASE_URL locally to the hosted connection with TLS verification. Keep the local DATABASE_URL pointing at loopback. Use the same random 32-byte hexadecimal WORKSPACE_KEY on both sides and independent APP_KEY values for sessions. Back up these keys securely. Set the exact HTTPS APP_ORIGIN for production. Never transfer PREVIEW_KEY to a hosted environment.
- To import an existing local preview, use `node --env-file=.env --import tsx scripts/share-workspace.ts` before restarting the worker. The import requires a separate empty destination, refuses to transfer mailbox credentials and verifies that the encrypted record round-trips. Set WORKSPACE_KEY only when using the shared database.
- Private builds use FIELDWORK_PROFILE, a server-only base64 gzip JSON profile containing the candidate fields from the private module plus résumé templates for each track. The eight versions use a bitmask for phone, LinkedIn and notes, with placeholders `{{phone}}`, `{{linkedin}}` and `{{notes}}`. Keep this value in production secrets only. Production with a shared key fails closed without the profile.
- Optional HTTPS sign-in supports separate administrator and candidate access keys. For each, generate a distinct random 32-byte base64url key. Set only its SHA-256 hex digest in HOSTED_ADMIN_HASH or HOSTED_CANDIDATE_HASH on the server. An access key grants the permissions of its account. Never commit or post a key or launcher. Replace the corresponding digest and redeploy to rotate a key. Existing sessions last up to 12 hours. Protect the original like a password. This account has no mailbox grant. Keep ENABLE_SEND off until the candidate completes the live setup.
- An optional HOSTED_DEVELOPER_HASH uses the same key format for the profile’s reviewer account. Sign-in requires an active reviewer with **Deploy updates** enabled in Accounts. Turn off that permission to invalidate the reviewer’s sessions and disable developer key access. Rotate the key when changing reviewers.
- Scheduled searches continue locally at 6 am Melbourne time. In shared mode the worker checks for manual requests every 30 minutes to allow the hosted database to sleep. The local service needs to be online to search. In shared mode use the production Suggestions drawer for GitHub releases.

## Deployment and testing

For Docker Compose, copy .env.example to a new .env, set APP_KEY to the output of `openssl rand -hex 32`, PREVIEW_KEY to a different random value, and POSTGRES_PASSWORD to a separate alphanumeric secret. Prepare src/lib/personal.ts before startup. Run `docker compose up -d --build`. Set the correct origin and put a TLS reverse proxy in front of the loopback binding for live use. PostgreSQL has no published port. Avoid running the native and Compose versions on the same port.

```sh
npm run check
npm test
npm run build
```

Tests cover phrase combinations, negative cases, access, revision invalidation, provider extraction, file formats and upgrade validation. Use a test mailbox before enabling real delivery. The application cannot establish immigration eligibility, employer intent or interview success.
