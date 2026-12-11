# What I would change before running this in production

The take-home is built to be correct and secure at small scale. These are the changes I
would make before real neighbors used it, roughly in priority order.

## Notifications and n8n

- **Real delivery.** Replace the logged mock in "Deliver notification" and "Send reminder"
  with an email provider (Postmark or SES) behind an n8n credential, with a verified sending
  domain (SPF, DKIM, DMARC) and an unsubscribe link on reminders.
- **Durable queue instead of fire-and-forget.** Convex already retries the loan event four
  times with backoff and records the final failure. In production I would add an outbox table
  (one row per event, status, attempts) so events survive deploys and can be replayed from the
  admin page, rather than relying only on scheduled functions.
- **Secret rotation.** Accept two secrets per direction during rotation (current and previous)
  and drop the old one after a deploy window. Today a rotation needs Convex and n8n to be
  updated at the same moment.
- **Run n8n properly.** Postgres instead of SQLite for n8n, queue mode with a worker, HTTPS
  in front of the webhook, and the webhook path kept private (it is still signed, but there is
  no reason to advertise it).
- **Alerting.** The error workflow records failures in Convex where admins can see them. I
  would also page someone (Slack or PagerDuty) when the daily reminder run fails twice in a row.

## Data and privacy

- **Retention.** Delete or anonymise returned loans and automation events after a fixed
  period (for example 12 months). Today they are kept forever.
- **Account deletion.** Handle Clerk's `user.deleted` webhook to remove the profile, their
  listings and pending requests, and anonymise finished loans.
- **Keep email out of Convex where possible.** Notifications could look up the email from
  Clerk at send time, so the app database never stores it.
- **Audit log** for admin actions (listing removed, Trusted Lender changed) with who and when.

## Product and scale

- **Pagination.** Lists use `collect()`/`take()`. Fine for one neighborhood, but the tool
  list, admin views and overdue query should be paginated before a few thousand rows.
- **Search and location.** Real neighborhoods need distance, not just categories.
- **Images** for listings through Convex file storage, with size limits and moderation.
- **Abuse controls.** Rate limit requests per user, limit open requests per borrower, and let
  owners block someone.
- **Time zones.** Dates are stored as calendar days and the server accepts "yesterday in UTC"
  as the earliest start, which works for one region. For a wider audience I would store each
  user's time zone and evaluate "today" and "overdue" in it.

## Engineering

- **End-to-end tests** with Playwright against a preview deployment (sign in with Clerk test
  users, borrow, approve, return).
- **Preview environments** per pull request (Vercel preview plus a Convex preview deployment).
- **Observability.** Sentry for the frontend and Convex log streaming to a log service.
- **Dependency hygiene.** Renovate with grouped updates and CI required before merge.
