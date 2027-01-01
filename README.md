# CourseAttendance

Project II · P42 · Class Attendance with Rotating Codes and Fraud Detection

CourseAttendance is a university attendance system for courses and labs. The
project goal is an instructor-led attendance session with rotating QR codes,
student check-in, and fraud signals that the instructor reviews.

## Current functionality

- Sign in with an administrator-created Supabase Auth account.
- Set up courses and groups and assign instructors through the API. Assigned
  instructors can create weekly meetings and reschedule individual occurrences.
- See scheduled meetings for an enrolled group in the student timetable at
  `/orar`. Times are shown in the Europe/Bucharest time zone.
- Import the third-year ISM Excel roster at `/lista-studenti`. The import
  associates confirmed demo accounts and keeps students without a matching
  account on the roster. Repeating an unchanged import creates no duplicates.
- Start an online attendance session from the timetable. The default duration
  is 30 minutes. Instructors can close it early and reopen the results later.
  The live roster shows attendance status and check-in times. The separate
  projection shows a QR code and six digits that rotate every 10 seconds.
- Find active sessions in the student timetable, scan the QR code or enter
  the digits manually, and review attendance history by course.

The server accepts the previous, current and next code windows and records
one check-in per enrolled student per session. A valid check-in more than
10 minutes after the scheduled start counts as present with a late marker.
See the [attendance walkthrough](docs/ATTENDANCE.md).

The [private attempt journal](docs/FRAUD-DETECTION.md#attempt-journal) records
outcomes without storing submitted codes or session secrets. The server
rejects a code matching only the window two rotations back and records it
separately from other invalid codes. The [code age explanation](docs/FRAUD-DETECTION.md#code-age-explanation)
covers possible causes and limits. The [synthetic review workflow](docs/FRAUD-DETECTION.md#local-review)
shows priority, contributions, history and instructor decisions on the local roster.
The [local location walkthrough](docs/FRAUD-DETECTION.md#local-location-walkthrough)
covers optional participation, seven synthetic scenarios and instructor review.
The app does not collect device location. Real use remains pending
[approval and verified campus information](docs/FRAUD-DETECTION.md#location-limitations-and-pilot-approval).

Assigned instructors can [correct attendance](docs/ATTENDANCE.md#manual-corrections)
with a reason even when fraud checks are disabled. Students added after a session
closed remain unregistered for that session until an instructor resolves it.

Assigned instructors can review course attendance at `/rapoarte`, correct
individual records and download a two-sheet Excel workbook for all authorized
groups. See the [report guide and sample](docs/REPORTS.md).

## Hosted demo and deployment

Open the [hosted demo](https://courseattendance.vercel.app/). On pushes to
`main`, [GitHub Actions](.github/workflows/ci.yml) waits for CI to pass,
checks that the revision is still current, applies pending Supabase migrations
and deploys to Vercel. It then verifies the login page, database health and
rejection of unauthenticated API requests over HTTPS.
See the [deployment guide](docs/DEPLOY.md) for configuration and verification.

## Start locally with Docker Compose

Install Docker Engine with Docker Compose v2 or newer. From a checkout that
includes `compose.yaml`, run:

```bash
cp .env.example .env
docker compose up -d --wait
```

Open [the app](http://127.0.0.1:3000). Next.js starts after Auth, the application
migrations, and the data API are ready. The first run downloads images and
builds the app image. If port 3000 is already in use, change `APP_PORT` in
`.env` and open that port instead.

[The health endpoint](http://127.0.0.1:3000/api/health) returns HTTP 200 with
`{"status":"ok"}`. Use `docker compose ps` to see service status and
`docker compose down` to stop the stack. The database lives in a named volume
and retains data across restarts.

### Environment variables

| Variable | Use |
| --- | --- |
| `APP_PORT` | Host port for the Compose app. The example uses `3000`. |
| `SUPABASE_URL` | Base API URL used by Next.js. Compose sets its internal gateway URL. |
| `SUPABASE_PUBLISHABLE_KEY` | Public key used by the server's Supabase client. Compose generates its local equivalent. |
| `DATABASE_URL` | Server connection used by the PostgreSQL health check and attendance transactions. Compose uses a local Unix socket. |
| `DATABASE_CA_CERT` | Optional PEM certificate for verified TLS when connecting to the hosted database. |

[.env.example](.env.example) contains the Compose port and variable references.
The quickstart generates local Auth signing credentials in its own stack.
Hosted settings are described in the [deployment guide](docs/DEPLOY.md).

### Try the Excel import and timetable

From the repository root, choose a local demo password of at least 12
characters. The seed command creates two synthetic accounts and a demo course
with both groups and three meetings. It also lets you set the demo password
again on repeat runs.

```bash
read -r -s -p 'Local demo password: ' DEMO_PASSWORD
printf '\n'
printf '%s' "$DEMO_PASSWORD" | docker compose exec -T app node docker/seed-demo.mjs
unset DEMO_PASSWORD
```

Make a single-sheet `.xlsx` file with the rows below. The importer accepts files
up to 1 MiB and 500 student rows. Both addresses are synthetic. The second row
stays pending until a matching account exists.

| Nr. crt. | Nr. matricol | Nume și prenume | Semigrupă | E-mail |
| --- | --- | --- | --- | --- |
| 1 | 101 | Demo Student One | 1 | compose-student-demo@ulbsibiu.ro |
| 2 | 102 | Demo Student Two | 2 | compose-pending-demo@ulbsibiu.ro |

1. Sign in as `compose-instructor@example.test` with the password you entered.
   Open **Lista studenților** at `/lista-studenti`, choose **Compose Demo Lab**, and upload
   the workbook. The list shows one linked account and one pending student.
2. Upload the same file again to confirm there are still two rows. Change the
   first student's subgroup in a copy and upload it to confirm the import
   reports a conflict and leaves the roster intact.
3. Sign out and sign in as `compose-student-demo@ulbsibiu.ro`. Open `/orar`
   and select **Compose Demo Lab → 31/1**. The timetable shows three meetings at
   10:00 Bucharest time.

### Try online attendance

1. In a separate browser profile, sign in as the instructor. Open `/orar`,
   choose **Compose Demo Lab → 31/1** and select **Pornește prezența** for
   one meeting. Open **Proiectează QR**.
2. In the student profile, select **Înregistrează prezența** under
   **Sesiuni active** and enter the six digits on the projection.
3. Check that the instructor roster updates. Select **Închide sesiunea**
   and verify the student's result under **Istoricul prezențelor**.

## Architecture

```mermaid
flowchart LR
    Browser --> App["Next.js app"]
    App --> Gateway["Supabase API gateway"]
    Gateway --> Auth["Supabase Auth"]
    Gateway --> Rest["PostgREST"]
    Auth --> DB[("PostgreSQL")]
    Rest --> DB
    App -->|Health and attendance| DB
    Migrations["Versioned SQL migrations"] --> DB
```

Compose runs these services locally. Vercel hosts the application and managed
Supabase provides Auth and PostgreSQL for the hosted demo.
[Architecture details](docs/agents/ARCHITECTURE.md)

## Run the checks

Use the Supabase CLI stack for development and integration tests. This workflow
requires Node.js 22, npm, Docker Engine, and Python 3 for the ledger check.

```bash
npm ci
npx supabase start --exclude realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
npx supabase migration up
```

Keep that stack running and use a separate terminal at the repository root.

```bash
npm run lint
npm test
npm run build
python3 docs/agents/tools/ledger-lint.py
npx playwright install chromium
node scripts/test-local.mjs
```

The test runner reads the local Supabase configuration and starts temporary
Next.js servers on ports 3100, 3101 and 3102. Port 3102 exercises the roster
with review disabled against the same local database. The runner creates and removes its own
synthetic Auth users and course data. On Linux, if Chromium reports missing
system libraries, use `npx playwright install --with-deps chromium`.

Use `RUN_SCORING_LOAD=1 node scripts/test-local.mjs` to include two local
scoring workloads with 200 submissions each. This creates temporary synthetic
accounts in the CLI stack. The projection and student views exclude review data.

The default integration run includes the attempt journal and skips the k6
load test. With k6 on your PATH, include the 200 requests in 10 seconds
scenario by running `RUN_ATTENDANCE_LOAD=1 node scripts/test-local.mjs`.

## Upcoming work

- Explain advisory signals to instructors and measure false positives during
  three real meetings with at least 20 students. Pilot permissions are pending.
- Add university sign-in, PWA installation and offline session synchronization.
- Support absence documents, approval by authorized staff and exam eligibility.
- Confirm the official semester report format and delivery process with the
  instructor and record acceptance of the sample workbook.

## Project references

- [Requirements and test evidence](docs/REQUIREMENTS.md)
- [Deployment and HTTPS verification](docs/DEPLOY.md)
- [Context and terminology](CONTEXT.md)
- [Open questions](docs/agents/OPEN-QUESTIONS.md)
- [Graffino workflow](docs/agents/README.md)
