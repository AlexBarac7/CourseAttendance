# Deploy and verify the demo

The [public demo](https://courseattendance.vercel.app/) was verified over
HTTPS on 2026-12-07. The production deployment used the local
`feat/live-login` checkout. [Vercel deployment](https://vercel.com/alex-374c/courseattendance/CzVXfneGREDcYK1peemSoLfSddf2)

## Provision Supabase

Create a dedicated hosted Supabase project for CourseAttendance with no pilot
data. Enable email authentication and turn off public signups in Auth. From
Auth Users, create a synthetic email and password account and confirm it as
an administrator. Keep the demo credentials in the owner's password manager
or the approved submission channel.

The workflow applies [versioned migrations](../supabase/migrations/) for
scheduling, roster import and attendance. For the timetable demo, assign the
synthetic user the student role and enroll it in a scheduled group. For the
import demo, assign a confirmed instructor account to a course with groups
31/1 and 31/2.

## Configure Vercel

Select the Next.js preset and Node.js 22 in the dedicated CourseAttendance
Vercel project. Configure the following server variables in its production
environment.

| Variable | Value |
|---|---|
| `SUPABASE_URL` | Project URL from the Supabase Connect dialog |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key for the same project |
| `DATABASE_URL` | Supabase transaction pooler URI with its database password, without SSL query parameters |
| `DATABASE_CA_CERT` | PEM contents of the Supabase root certificate from the database settings |

Use the pooler address from Supabase Connect and add the database URI as a
sensitive value. The app verifies the pooler's certificate and hostname with
the configured CA. The application uses the publishable key for sign-in and
session validation. Account creation stays in the Supabase admin interface.
The verifier receives the demo credentials separately from the Vercel runtime.
[Supabase Connect guide](https://supabase.com/docs/guides/database/connecting-to-postgres)

Set the Supabase Auth site URL to https://courseattendance.vercel.app.

## Production from main

Before merging, configure these [Actions secrets](https://github.com/AlexBarac7/CourseAttendance/settings/secrets/actions).

| Name | Source |
|---|---|
| SUPABASE_PROJECT_REF | CourseAttendance project reference |
| SUPABASE_ACCESS_TOKEN | Scoped token for CourseAttendance with Read only for Project settings, Connection pooling and Production branches, and Read and write for Database |
| VERCEL_ORG_ID, VERCEL_PROJECT_ID | orgId and projectId from the linked Vercel project |
| VERCEL_TOKEN | Vercel token authorized to deploy the project |

After an approved merge, the [production job](../.github/workflows/ci.yml)
waits for ledger and demo checks. It serializes releases and checks the SHA
against main before running Supabase CLI. It applies pending migrations in
order, then deploys the checkout with Vercel CLI and checks the public URL.
[Git settings](../vercel.json) disable the parallel Git deployment for main.
Other branches retain preview deployments.

If a migration fails, inspect the remote history and resolve the discrepancy
before retrying. Keep migrations compatible with the previous app because
a failed deployment can leave it serving the updated database. If smoke tests
fail, inspect the active deployment and restore the previous compatible
deployment if needed. Retry the failed job only while its SHA is current.

## Verify over HTTPS

Run the three public checks from a checkout with npm dependencies installed.

```bash
SMOKE_BASE_URL=https://courseattendance.vercel.app npx playwright test tests/demo.spec.ts --grep @production
```

Expect 200 from /login and /api/health with a successful PostgreSQL query,
and 401 from /api/session without cookies. Redirects fail these checks.

## Production verification on 2026-12-23

After [PR #15](https://github.com/AlexBarac7/CourseAttendance/pull/15),
[GitHub Actions run 51293936578](https://github.com/AlexBarac7/CourseAttendance/actions/runs/51293936578) passed on
`2ddd05ea6b1da17d839caf67e6f82e66a1942fcb`. CI applied all three migrations
to local Supabase and passed 48 Playwright tests. Before the merge, the
hosted history matched all three versions, including 20261211110817 from
issue #5. The production job reported `Remote database is up to date.`
This run verified the case with zero pending migrations.

The [Vercel deployment](https://vercel.com/alex-374c/courseattendance/AwTCUL1N1AXzUEtkAz6wZMmpybcM)
was READY on the public domain with the same commit SHA. All three public
checks passed from the GitHub runner in 2.1 seconds.

On 2026-12-23 the project owner verified the public site on a phone using
mobile data with the developer laptop powered off. The timetable and
attendance records loaded, `/api/health` returned `{"status":"ok"}` and
`/api/session` returned `{"authenticated":true}`. The GitHub runner separately
verified HTTP 401 without a session.

## Optional authenticated checks

Run the browser checks from the same checkout with the deployed HTTPS origin
in `SMOKE_BASE_URL` and the privately supplied credentials in `DEMO_EMAIL`
and `DEMO_PASSWORD`. Install Chromium with `npx playwright install chromium`
and run `npx playwright test tests/demo.spec.ts`.

The suite checks the public page and login form, invalid credentials, demo
sign-in and sign-out, session cookie flags, HTTP 401 without a session and
HTTP 200 after PostgreSQL answers. It checks HTTP 503 locally against a
separate instance configured with an unreachable database.
