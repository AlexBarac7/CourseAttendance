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

The first hosted demo used the project's Auth endpoint and a PostgreSQL health
query. The timetable also needs the [course scheduling migration](../supabase/migrations/20261211110817_course_scheduling.sql).
Apply it to the hosted database before deploying the timetable. Assign the
synthetic Auth account the `student` role in `account_roles` and enroll it in a
demo group with scheduled meetings.

The instructor import also requires the [roster import migration](../supabase/migrations/20261211122749_excel_roster_import.sql).
Apply it before publishing the import page. To try the import on the hosted
demo, create a confirmed synthetic Auth account with the `instructor` role and
assign it to a demo course with groups 31/1 and 31/2. Production migration and
deployment automation are tracked in [issue #6](https://github.com/AlexBarac7/CourseAttendance/issues/6).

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

From the checkout, run `vercel deploy --prod --project courseattendance` in
the project's Vercel scope after deployment approval. Wait for the deployment
to become Ready and copy its public HTTPS alias. Set that alias as the site
URL in Supabase Auth.

## Verify over HTTPS

Run the browser checks from the same checkout with the deployed HTTPS origin
in `SMOKE_BASE_URL` and the privately supplied credentials in `DEMO_EMAIL`
and `DEMO_PASSWORD`. Install Chromium with `npx playwright install chromium`
and run `npx playwright test`.

The suite checks the public page and login form, invalid credentials, demo
sign-in and sign-out, session cookie flags, HTTP 401 without a session and
HTTP 200 after PostgreSQL answers. It checks HTTP 503 locally against a
separate instance configured with an unreachable database.
