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
  account on the roster. [Issue #7](https://github.com/AlexBarac7/CourseAttendance/issues/7)

- Start an online session from the timetable, project a rotating QR and check in
  using the camera or six digit code. See the [walkthrough and load test](docs/ATTENDANCE.md).

A [hosted demo](https://courseattendance.vercel.app/) is also available.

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
   Select **Importă lista de studenți**, choose **Compose Demo Lab**, and upload
   the workbook. The list shows one linked account and one pending student.
2. Upload the same file again to confirm there are still two rows. Change the
   first student's subgroup in a copy and upload it to confirm the import
   reports a conflict and leaves the roster intact.
3. Sign out and sign in as `compose-student-demo@ulbsibiu.ro`. Select **Vezi
   orarul → Compose Demo Lab → 31/1**. The timetable shows three meetings at
   10:00 Bucharest time.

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
Next.js servers on ports 3100 and 3101. It creates and removes its own
synthetic Auth users and course data. On Linux, if Chromium reports missing
system libraries, use `npx playwright install --with-deps chromium`.

## Upcoming work

- [Automated hosted migrations and smoke checks](https://github.com/AlexBarac7/CourseAttendance/issues/6)
- Classroom verification of the online attendance flow under real network conditions.
- University sign-in, instructor fraud review, absence excuses, attendance
  reports, and offline synchronization. The [requirements matrix](docs/REQUIREMENTS.md)
  tracks the implementation and evidence for each.

## Project references

- [Requirements and test evidence](docs/REQUIREMENTS.md)
- [Deployment and HTTPS verification](docs/DEPLOY.md)
- [Context and terminology](CONTEXT.md)
- [Open questions](docs/agents/OPEN-QUESTIONS.md)
- [Graffino workflow](docs/agents/README.md)
