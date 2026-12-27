# Fieldwork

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

## Application workflow

- Open **Job feed** or import an original listing by URL or pasted text. Include an Australian location, the job title, employer and the unmodified advertisement. Check the closing date. Matching is conservative and can miss valid ads or misunderstand wording. Verify the source before applying.
- **Review queue** provides an editable résumé, cover letter, criteria, work samples, screening answers, email and check results. Compare the fit score to the actual role requirements. Scores do not predict interviews or verify visa eligibility.
- **Profile & portfolio** provides three résumé exports and a project portfolio. Rebuild existing drafts after changing the profile. Edits invalidate approvals. Store only material the candidate is authorised to use.
- **Applications** supports manual outcome tracking, follow-up prompts and mock interview practice. An Outlook acceptance indicates handoff to Microsoft. Verify uncertain submissions with the mailbox before recording an outcome. The app does not read replies.
- **Networking** lists upcoming Melbourne or Victorian online events found on the PIA calendar. Save events, export calendar files and record contacts. Additional organisers can be added as individual events. Distances are user-entered.
- **Insights** separates early results from applications at least 28 days old. Compare groups with sufficient volume before changing strategy.

## Private setup

1. npm ci creates the ignored file `src/lib/personal.ts` from `templates/personal.ts` if it does not exist. Replace the three placeholder addresses with distinct lowercase accounts. Use a Google account for the administrator and a personal Microsoft mailbox for the candidate. Replace the fictional name, education, location, résumé builder and all four project examples. Their order is site analysis, housing policy, strategic report and design documentation.
2. Keep personal.ts, .env, .local, .next and document exports private. Back up the database, APP_KEY and personal.ts separately in encrypted storage. The server stores workspace contents and OAuth tokens in an authenticated encrypted record in PostgreSQL. The operator has access to the keys. This app is for one trusted team sharing a single candidate profile.
3. Set APP_ORIGIN to the exact origin without a trailing slash. Register Google and Microsoft OAuth web redirects ending in `/api/auth/google` and `/api/auth/microsoft`. Set GOOGLE_ID, GOOGLE_SECRET, MS_ID and MS_SECRET. Allow personal accounts in the Microsoft registration. Use LOCAL_PREVIEW=0 and HTTPS for a hosted instance. Never expose preview to a network.
4. In **Accounts**, the administrator can allow or revoke addresses, set Viewer, Editor or Approver, and grant a separate release permission. Google sign-in accepts verified Gmail or Workspace identities. Microsoft sign-in uses a personal Outlook, Live or Hotmail address. Initial sign-in binds the provider subject. Access changes invalidate old sessions. Viewer means read access to the candidate and documents, plus posting suggestions. Editors can prepare applications. The owner and administrator identities are reserved.
5. The candidate verifies work conditions and expiry, connects their mailbox in Settings and explicitly delegates approval in Accounts. A delegated approver can send individually approved revisions from that mailbox. The administrator has no automatic send permission. Sending also requires ENABLE_SEND=1, a seven-day live workspace trial, a current approval from the person sending and a separate send action. Use the advertised recipient only.
6. For portals that allow form assistance, run `npm run extension` and load the extension directory unpacked in Chrome or Edge. Copy prefill in Review, paste it into the extension on the same hostname and check the highlighted fields. Complete remaining questions, documents, consent and submission manually. Do not automate restricted portals.

## Sources and optional providers

The worker uses pg-boss and Melbourne time. Scheduled scans run at 06:00, 09:00, 12:00, 15:00, 18:00 and 20:00. Manual scans queue through PostgreSQL. Run `node --import tsx src/worker.ts --once` to run a single scan.

The included adapters cover Planning Jobs, PIA event cards and selected SmartRecruiters public postings. Employers accepts permitted public career page URLs, or JSON listings from api.lever.co, api.ashbyhq.com and boards-api.greenhouse.io. Check publisher terms before use. The importer does not log in to job boards, defeat access controls or guarantee exhaustive coverage. If a site blocks extraction, paste an authorised copy. Empty feed days are normal.

BRAVE_KEY enables broader discovery with a cap of 25 queries a day. Search results are transient. CF_ACCOUNT and CF_TOKEN enable optional Workers AI writing and independent review after candidate consent. AI_DAILY_LIMIT defaults to 12 requests. CF_UPGRADES=1 separately allows unsupported suggestion text to be sent to Workers AI to match supported settings. Avoid personal information in suggestions. Leave keys unset for local templates and no paid provider calls. Request limits are not billing guarantees. Enforce free-tier limits with each provider.

## In-app releases

Any member can post in Suggestions. Authorised release managers can choose Implement, inspect the proposed TypeScript and preference changes, then choose Test & deploy. Try “Show Melbourne jobs with at least 80% fit”, “Add a follow-up panel” or “Use a blue accent”. The runner supports saved, follow-up, deadline, interview and location/fit panels, density, colour, dashboard headings, section visibility and default ordering. Unsupported requests need developer review.

The runner validates a fixed schema, generates dashboard code, runs tests, builds a separate Next.js instance and checks its health before moving traffic. It rechecks permissions before activation. Reload to see the update. Rollback rebuilds the previous dashboard. The runner updates the working tree locally. It never pushes to GitHub or runs commands supplied by chat. Review local changes before committing. The Docker web container keeps releases in its writable layer until recreation. Preserve these files outside the container before replacing it.

## Deployment and testing

For Docker Compose, copy .env.example to a new .env, set APP_KEY to the output of `openssl rand -hex 32`, PREVIEW_KEY to a different random value, and POSTGRES_PASSWORD to a separate alphanumeric secret. Prepare src/lib/personal.ts before startup. Run `docker compose up -d --build`. Set the correct origin and put a TLS reverse proxy in front of the loopback binding for live use. PostgreSQL has no published port. Avoid running the native and Compose versions on the same port.

```sh
npm run check
npm test
npm run build
```

Tests cover phrase combinations, negative cases, access, revision invalidation, provider extraction, file formats and upgrade validation. Use a test mailbox before enabling real delivery. The application cannot establish immigration eligibility, employer intent or interview success.
