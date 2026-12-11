# LendLoop

**Borrow what you need. Lend what sits idle.**

LendLoop is a neighborhood tool-lending board. Neighbors list tools they are happy to lend,
ask to borrow each other's for a date range, and owners approve, decline and mark loans as
returned. n8n handles the automation: it tells people when a request is made or answered, and
sends a daily reminder for anything overdue.

Stack: Next.js 16 (App Router), TypeScript, Clerk, Convex, n8n, Tailwind CSS, Vitest, Playwright.

**Live demo:** https://lendloop-hanzalah.vercel.app

Sign in with Google or any email. It runs on a Clerk development instance, so the sign-in box
shows "Development mode". Two neighbors (Lena and Bo) already have a few tools and loans, so the
board is not empty. The live demo has no n8n instance attached, so loan events are skipped there
and the Admin page shows no automation runs. Run the stack locally (below) to see the workflows, or watch
[a recorded run](docs/media/n8n-run.mp4) (2 minutes): a request triggers the signed
notification, the overdue workflow sends a reminder and writes it back, and a forced signature
mismatch fails the scheduled run, the error workflow reports it, and it shows on the Admin page.
In that recording the schedule was set to every minute so the failure happens on a real
scheduled run (n8n does not start error workflows for runs started by hand).

- [Features](#features)
- [Architecture](#architecture)
- [Security and data minimization](#security-and-data-minimization)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Tests and quality checks](#tests-and-quality-checks)
- [Project structure](#project-structure)
- [Decisions and trade-offs](#decisions-and-trade-offs)
- [Running in production](docs/PRODUCTION.md)

## Features

Public page (`/`): tagline, a read-only list of tools showing only name and category, and
a "Sign in to lend or borrow" button wired to Clerk.

Signed-in users get these pages:

| Page              | What you can do                                                                  |
| ----------------- | -------------------------------------------------------------------------------- |
| `/tools`          | Browse every tool with availability; filter by category, search, available only  |
| `/tools/[id]`     | Tool page: photo, owner, condition, booked dates, and the request form           |
| `/listings`       | List a tool (photo, name, category, condition, description), edit or remove it   |
| `/requests`       | Follow your requests, cancel one that is still pending                           |
| `/incoming`       | Approve or decline requests for your tools, mark loans as returned               |
| `/admin` (admins) | Remove any listing, see all loans, mark Trusted Lenders, see automation failures |

Each loan shows its recent automation activity, for example "Reminder sent 2 days ago".

Forms check input as you type and show each error under the field it belongs to. The server
returns the field name with its validation errors, so server-side messages land in the same
place. Finished actions get a success modal (new listing, request sent) or a short toast
(approve, decline, save). Destructive actions ask for confirmation first.

Photos are optional and stored in Convex file storage. The server checks type (JPG, PNG,
WebP) and size (5 MB) from the stored file, not from what the browser claims.

### Roles

| Action                                  | user                         | admin        |
| --------------------------------------- | ---------------------------- | ------------ |
| Create a listing                        | yes                          | yes          |
| Edit a listing                          | own only                     | own only     |
| Remove a listing                        | own only (not while on loan) | any          |
| Request a tool                          | not own                      | not own      |
| Approve / decline / mark returned       | own tools                    | own tools    |
| Cancel a request                        | own, pending                 | own, pending |
| See all loans and users, Trusted Lender | no                           | yes          |

Admins moderate. They deliberately cannot approve or return loans on someone else's behalf.

All of this is enforced inside Convex functions through
[`convex/lib/permissions.ts`](convex/lib/permissions.ts). The UI hides buttons for convenience
only. The admin role comes from the `ADMIN_EMAILS` deployment variable, never from the client.

### Loan lifecycle

- `requested` to `approved` (owner approves), then `approved` to `returned` (owner marks it returned)
- `requested` to `declined` (owner declines)
- `requested` is deleted if the borrower cancels it

Approving a request automatically declines any other pending request for overlapping dates,
and those borrowers are notified. A request cannot overlap a loan that is already approved.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js app]
  end
  UI -- sign in --> Clerk
  UI -- queries / mutations + Clerk JWT --> Convex[(Convex)]
  Convex -- "loan event (HMAC signed)" --> W1[n8n: Loan request notification]
  W2[n8n: Daily overdue reminders] -- "signed POST /automation/overdue-loans" --> Convex
  W2 -- "signed POST /automation/reminders" --> Convex
  W3[n8n: Error handler] -- "signed POST /automation/errors" --> Convex
  W1 --> Notify[Email / Slack / log]
  W2 --> Notify
```

Convex owns all data and rules:

- `convex/schema.ts`: `users`, `tools`, `loans`, `automationEvents`.
- `convex/tools.ts`, `convex/loans.ts`, `convex/users.ts`: public queries and mutations.
- `convex/notifications.ts`: sends loan events to n8n with retries.
- `convex/automation.ts`: overdue lookup and idempotent write-backs (internal only).
- `convex/http.ts`: the three signed HTTP endpoints n8n calls.
- `convex/lib/*`: pure, unit tested rules (dates, permissions, signing).

### Automation flows

1. Request notification. When a request is created or changes status, the mutation
   schedules `notifications.sendLoanEvent`. It runs after the transaction commits, so a slow or
   failing n8n never blocks or rolls back the user's action. It builds a minimal payload, signs it,
   and posts it to the n8n webhook. n8n verifies the signature, writes the message, delivers it and
   only then answers 200. Convex records the delivery against the loan.

If n8n is down or answers with an error, Convex retries after 1, 5 and 30 minutes. After the
fourth failure it records a `failed` event, which shows on the admin page.

2. Overdue reminders. n8n runs every day at 09:00 UTC. It asks Convex for overdue loans
   with a signed request, checks the signature on Convex's response, sends one reminder per loan,
   and writes the result back to `/automation/reminders`. One borrower failing does not stop the
   others. That loan is written back as `failed`.

3. Error workflow. Both workflows point to "LendLoop - Error handler". Any failed run is
   reported to Convex once per execution id and appears on the admin page, so nothing fails
   silently.

### Idempotency

Every automation record has a unique key, enforced in `automation.recordEvent` and
`automation.recordReminder`:

| Record            | Key                             |
| ----------------- | ------------------------------- |
| Loan notification | `loan-event:<loanId>:<status>`  |
| Overdue reminder  | `overdue:<loanId>:<YYYY-MM-DD>` |
| Workflow error    | `n8n-error:<executionId>`       |

Retries, re-runs on the same day, and n8n's own HTTP retries all map to the same row. A later
`sent` upgrades an earlier `failed` (a retry that worked). Nothing else overwrites a record.

## Security and data minimization

Signed in both directions. Every request between Convex and n8n is signed with
HMAC-SHA256 over `<unix timestamp>.<raw body>`, sent as `X-LendLoop-Signature: sha256=<hex>`
and `X-LendLoop-Timestamp`.

- Two secrets, one per direction. `OUTBOUND_SIGNING_SECRET` is used by Convex to sign what it
  sends (loan events and its HTTP responses). `INBOUND_SIGNING_SECRET` is used by n8n to sign
  what it sends. A leak of one does not let an attacker forge the other direction.
- Requests older than 5 minutes are rejected, which blocks replays.
- Signatures are compared in constant time.
- Convex also signs its responses, so the reminder workflow refuses to email anyone based on
  data that did not come from Convex.
- Bodies over 16 KB are refused, and every field from n8n is validated, including converting
  the loan id with `db.normalizeId` instead of trusting it.

Secrets live only in Convex deployment variables and in n8n's environment (`.env.n8n`,
git-ignored). Workflow JSON reads them through `$env`. A test fails the build if an exported
workflow contains anything that looks like a key or a hard-coded Convex URL.

Data minimization

- The public page gets `name` and `category` only (no photo, owner or description).
- Signed-in users see other people's first name only, never email or full name.
- A loan event sent to n8n contains the recipient's first name and email, the other person's
  first name, the tool name, the dates and the status. Nothing else.
- The overdue list contains first name, email, tool name, end date and days overdue.
- Error reports carry the workflow name, node name and error message, never the run's data.
- n8n keeps execution data only for failed runs (`saveDataSuccessExecution: none`).

### Threats and where they are covered

| Attack or failure                              | What stops it                                                                                         | Test                              |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------- |
| Signed-out visitor reads owner or loan data    | `tools.listPublic` returns `_id`, `name`, `category` only; every other query calls `requireViewer`    | `tests/convex/tools.test.ts`, e2e |
| User edits, removes or approves someone else's | Ownership and status rules in `convex/lib/permissions.ts`, checked inside every mutation              | `tests/unit/permissions.test.ts`  |
| User makes themselves admin or Trusted lender  | Role comes only from `ADMIN_EMAILS` (Clerk-verified email); `setTrustedLender` calls `requireAdmin`   | `tests/convex/loans.test.ts`      |
| Two borrowers ask for the same days at once    | Convex mutations are serializable transactions, so the overlap check and the insert cannot interleave | `tests/convex/loans.test.ts`      |
| Forged, tampered or replayed webhook           | HMAC over timestamp and raw body, 5-minute window (past and future), constant-time compare            | `tests/unit/signing.test.ts`      |
| Duplicate reminder or status after a retry     | Idempotency key per event, a retry returns `duplicate: true`                                          | `tests/convex/automation.test.ts` |
| n8n down or failing                            | Convex retries 1m, 5m, 30m, then records a failure; n8n retries and reports to Convex; admins see it  | `tests/convex/automation.test.ts` |
| Personal data in automation logs               | Payloads carry first names and the recipient's email only; n8n keeps data for failed runs only        | `tests/n8n/workflows.test.ts`     |

## Local setup

Requirements: Node 20.9+, a free [Clerk](https://clerk.com) account, a free
[Convex](https://convex.dev) account, and Docker for n8n (or an n8n Cloud account).

### 1. App

```bash
npm install
cp .env.example .env.local
```

### 2. Clerk

1. Create an application in the Clerk dashboard (email or Google sign in is fine).
2. Copy the publishable and secret keys into `.env.local`.
3. Go to Integrations and activate Convex. Copy the Frontend API URL it shows
   (for example `https://fond-cat-12.clerk.accounts.dev`).

### 3. Convex

```bash
npx convex dev      # logs in, creates a deployment, writes CONVEX_DEPLOYMENT and NEXT_PUBLIC_CONVEX_URL
```

In another terminal, set the deployment variables:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://fond-cat-12.clerk.accounts.dev
npx convex env set ADMIN_EMAILS you@example.com
npx convex env set OUTBOUND_SIGNING_SECRET "$(openssl rand -hex 32)"
npx convex env set INBOUND_SIGNING_SECRET "$(openssl rand -hex 32)"
```

Then start everything:

```bash
npm run dev         # Next.js on http://localhost:3000 and convex dev together
```

Sign in, list a tool, then sign in with a second account in a private window to borrow it.

### 4. n8n

```bash
cp .env.n8n.example .env.n8n
```

Fill in `.env.n8n`:

- `LENDLOOP_CONVEX_SITE_URL`: your deployment URL ending in `.convex.site` (HTTP actions).
- `LENDLOOP_OUTBOUND_SIGNING_SECRET` and `LENDLOOP_INBOUND_SIGNING_SECRET`: the same values
  you set in Convex (`npx convex env get OUTBOUND_SIGNING_SECRET`).
- `N8N_ENCRYPTION_KEY`: `openssl rand -hex 32`.

```bash
docker compose up -d       # n8n on http://localhost:5678
```

The workflows target n8n 2.x (tested on 2.49.9). In n8n:

1. Import the three files from `n8n/workflows/` (Workflows > Import from file).
2. Open LendLoop - Daily overdue reminders and LendLoop - Loan request notification,
   go to Settings > Error workflow and pick LendLoop - Error handler.
3. Activate the notification and reminder workflows.
4. Copy the production URL of the "Loan event webhook" node and give it to Convex. Convex
   cannot reach `localhost` on your machine, so expose n8n with a tunnel first
   (`cloudflared tunnel --url http://localhost:5678` or `ngrok http 5678`):

   ```bash
   npx convex env set N8N_LOAN_EVENTS_URL https://<tunnel-host>/webhook/lendloop-loan-events
   ```

To try the reminders without waiting a day, approve a loan, set its end date in the past in the
Convex dashboard, then open "LendLoop - Daily overdue reminders" and run it from the
Run manually trigger. The reminder appears under the loan as "Reminder sent just now".

Delivery is a logged mock (allowed by the brief), so messages show up in n8n's execution
log and `docker compose logs n8n`. To send real email, add a Send Email node after
"Deliver notification" / "Send reminder" and map `to`, `subject` and `text`.

## Environment variables

Next.js (`.env.local`)

| Name                                | Description                 |
| ----------------------------------- | --------------------------- |
| `NEXT_PUBLIC_CONVEX_URL`            | Written by `npx convex dev` |
| `CONVEX_DEPLOYMENT`                 | Written by `npx convex dev` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk dashboard             |
| `CLERK_SECRET_KEY`                  | Clerk dashboard             |

Convex (`npx convex env set`)

| Name                      | Description                                    |
| ------------------------- | ---------------------------------------------- |
| `CLERK_JWT_ISSUER_DOMAIN` | Clerk Frontend API URL                         |
| `ADMIN_EMAILS`            | Comma-separated emails that get the admin role |
| `N8N_LOAN_EVENTS_URL`     | Production URL of the n8n loan event webhook   |
| `OUTBOUND_SIGNING_SECRET` | Convex signs with it, n8n verifies             |
| `INBOUND_SIGNING_SECRET`  | n8n signs with it, Convex verifies             |

If `N8N_LOAN_EVENTS_URL` is not set, the app works and simply skips notifications.

n8n (`.env.n8n`): `LENDLOOP_CONVEX_SITE_URL`, `LENDLOOP_OUTBOUND_SIGNING_SECRET`,
`LENDLOOP_INBOUND_SIGNING_SECRET`, `N8N_ENCRYPTION_KEY`.

## Tests and quality checks

```bash
npm test               # all tests
npm run test:coverage  # with coverage
npm run check          # typecheck, lint, prettier, n8n export in sync, tests
```

| Suite          | What it covers                                                                                                                                                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit`   | Date rules, the full permission matrix, HMAC signing against an OpenSSL vector, UI formatting                                                                                                                                                                           |
| `tests/convex` | Every query and mutation against an in-memory Convex (`convex-test`): access control for each role, the loan lifecycle, overlap rules, the signed HTTP endpoints (bad signature, replay, bad input), idempotent write-backs, and notification retries with a mocked n8n |
| `tests/n8n`    | Runs the real Code node source with payloads signed by the Convex code, and checks the exported workflows: in sync with the source, valid connections, retries on, no secrets                                                                                           |

CI (`.github/workflows/ci.yml`) runs all of this plus a production build on every push.

### Browser tests

`tests/e2e` drives the real app in Chrome with Playwright, signed in through Clerk's testing helpers:

- the public page shows name and category only, and signed-out visitors cannot open signed-in pages
- a lender sees the field error under Name, lists a tool and gets the success modal
- a borrower sees date errors under each date field, sends a request and gets the success modal
- the lender approves, the borrower sees it, a non-admin is refused on `/admin`, and the test tool is cleaned up

CI runs them too when the repository has `E2E_BASE_URL`, `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` set as GitHub secrets.

They need a Clerk development instance and a Convex deployment (the same env vars as the app, plus `CLERK_SECRET_KEY`). Two test users with `+clerk_test` emails are created on the first run.

```bash
npx playwright install chromium
npm run test:e2e                                   # starts next dev on :3000
E2E_BASE_URL=https://your-preview.vercel.app npm run test:e2e
```

## Project structure

```
convex/                 backend: schema, functions, HTTP endpoints
  lib/                  pure rules shared by all functions (dates, permissions, signing)
src/
  app/                  Next.js routes, (app)/ is the signed-in area
  components/           UI pieces and the Convex + Clerk provider
  lib/format.ts         display helpers
  proxy.ts              Clerk route protection (Next.js 16 "proxy", formerly middleware)
n8n/
  code/                 JavaScript for each n8n Code node (linted and tested)
  build-workflows.mjs   builds the importable JSON from code/
  workflows/            exported workflows to import into n8n
tests/                  unit, convex and n8n test suites
docs/PRODUCTION.md      what changes before real users
docker-compose.yml      self-hosted n8n
```

The Code node scripts live in `n8n/code` as plain files so they can be linted, reviewed and
tested like the rest of the code. `npm run n8n:build` writes the JSON in `n8n/workflows`, and CI
fails if the two drift apart.

## Decisions and trade-offs

- Dates are calendar days (`YYYY-MM-DD`), not timestamps. Lending is day based, and it
  avoids a whole class of time zone bugs. The server accepts "yesterday in UTC" as the earliest
  start, so someone west of UTC is never told their today is in the past.
- Loans are capped at 30 days to keep tools moving.
- Status is captured when the event is scheduled, not read when it is sent. If an owner
  approves a request before the "new request" message went out, both messages still describe
  what actually happened. (A test caught this.)
- Notifications are sent from Convex, reminders are pulled by n8n. Events happen in the
  app, so the app pushes them. The daily schedule is a workflow concern, so n8n owns it and
  Convex only answers signed questions.
- Plain HMAC instead of an n8n credential type for the signature, because n8n has no
  built-in HMAC credential. The secrets still never appear in code or exported JSON.
- Cancelling deletes the request rather than adding a "cancelled" state. A withdrawn
  request carries no useful history.
- Admins can remove a tool that is on loan, for moderation. The loan stays so the borrower
  still gets reminded to return it. It shows as "Removed listing".

What I would change for production is in [docs/PRODUCTION.md](docs/PRODUCTION.md).
