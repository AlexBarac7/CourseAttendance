# Architecture — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
The Next.js App Router application provides the public home page, demo
authentication, a PostgreSQL health endpoint, course scheduling APIs, and an
authenticated timetable at `/orar`. Assigned instructors can import and view
their course roster at `/lista-studenti`. The
[approved stack](DECISIONS.md) uses Vercel and managed Supabase in production.

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| Next.js app | `app/` | Renders the home, sign-in and account pages and serves the health, session, and course scheduling APIs | Browser, Supabase Auth, PostgreSQL |
| Local development | `supabase/config.jsonc` | Configures PostgreSQL, Auth, and Storage for the CLI and CI workflow | Docker Engine |
| Compose quickstart | `compose.yaml`, `docker/` | Starts the app, Auth, PostgREST, and PostgreSQL for evaluation | Docker Engine |
| Working rules | `AGENTS.md`, `CLAUDE.md` | Agent workflow | Knowledge ledger |
| Knowledge ledger | `docs/agents/` | Decisions, patterns, contracts, and questions | Working rules |
| CI | `.github/workflows/ci.yml` | Validates the ledger, builds the app and runs browser, scheduling API, and PostgreSQL integration tests with local Supabase | GitHub Actions, Docker Engine |
| Workflow skills | `.claude/skills/`, `.agents/skills/` | Planning and implementation instructions | Agent definitions |
| Agent definitions | `.claude/agents/` | Planner and builder roles | Workflow skills |

## Data flow
Next.js sends email and password to Supabase Auth from a Server Action and
stores the session in HttpOnly cookies. The session endpoint verifies the
user with Supabase Auth. The public health endpoint runs `select 1` through
the PostgreSQL connection pool. Course Route Handlers verify the user and
role, then use the same user-scoped client for database requests so policies
enforce course and group access at the database boundary. The first Admin
role is provisioned in `account_roles` by a database operator after creating
the Supabase Auth account.

The timetable links from the account page and reads courses, groups, and
meetings through the same authenticated APIs. It displays meeting times in
Europe/Bucharest.

The [online attendance API](../../app/attendance/server.ts) authenticates through
Supabase and uses a server PostgreSQL connection for transactions. Each query
that authorizes an operation checks the assigned instructor or enrolled student.
The timetable reads limited session metadata through Supabase RLS. The instructor
panel and separate projection live under `/prezenta`. The student scanner at
`/scaneaza` decodes QR images locally. See [timing and concurrency](../ATTENDANCE.md).

For synthetic sessions the server groups private attempts before calculating
[review priority](../../app/attendance/scoring.ts). The assigned instructor
reads this through the existing roster handler. The [review endpoint](../../app/api/attendance/[id]/review/route.ts)
checks the assignment and current version under the session lock. An explicit
confirmation writes the absence and its audit entry in one transaction.
The student endpoint projects the official reason only. The QR projection
uses the separate code handler. See [local review](../FRAUD-DETECTION.md#local-review).

The instructor-only [history handler](../../app/api/attendance/[id]/history/route.ts)
resolves a session-bound roster key after checking the course assignment.
The [history query](../../app/attendance/history.ts) uses the authorized group
and course and supports unlinked roster entries. It batches review evidence,
then separates it by session before evaluating signals. The response omits
decision tokens, profile identifiers and other students' records. Opening
history does not write attendance or change review priority.

The [membership migration](../../supabase/migrations/20261229130000_membership_corrections.sql)
combines enrollment and roster dates in a private view. The
[correction handler](../../app/attendance/roster.ts) locks the session against
check-ins and verifies assignment and row version. A course lock serializes
pending corrections with Excel imports. Pending rows use the course roster
number until the first account link transfers their history and latest status
in the import transaction. The private audit table keeps internal notes out of
student responses. See D-070 and D-071.

## Interface

The [root layout](../../app/layout.tsx) loads Geist and global tokens. Authenticated workspaces render [AppShell](../../app/components/layout/app-shell.tsx) using the account role for navigation. The projection is a sibling of the instructor panel and has no workspace navigation. The timetable and bottom navigation open /scaneaza. The scanner returns to the active session list and highlights the result. See [D-086](DECISIONS.md) and the [interface mockups](../design/README.md).

## State and storage
The Supabase CLI configures PostgreSQL, Auth, and Storage for local development.
The [initial migration](../../supabase/migrations/20261211110817_course_scheduling.sql)
defines account roles, courses, groups, instructor assignments, enrollments,
and meetings. See [D-008](DECISIONS.md#d-008--limit-access-to-the-initial-course-scheduling-workflow)
for the scheduling permissions.

The [roster migration](../../supabase/migrations/20261211122749_excel_roster_import.sql)
stores imported students and their group independently of account setup. The
server reads an ISM third-year workbook in memory and sends the validated rows
to PostgreSQL. PostgreSQL verifies the instructor's assignment and saves the
roster and any new account enrollments in one transaction. Reimporting can
associate an account that has since been confirmed. Email or group conflicts
leave the existing roster and enrollments intact. See [D-010 and D-011](DECISIONS.md#d-010--keep-roster-students-whose-accounts-are-pending).
The [excuse migration](../../supabase/migrations/20261230180000_absence_excuses.sql)
creates a private bucket when Supabase Storage is available. The [server](../../app/excuses/server.ts)
reserves an immutable path for the signed upload. It checks the owner's document
before committing the request, selected meetings and version snapshot together.
Storage policies restrict access to the owner and the assigned instructor for
submitted files. The [shared meeting query](../../app/attendance/outcomes.ts)
applies decisions in both histories and the student overview. See the
[synthetic walkthrough](../EXCUSES.md) for verification and limits.

The [meeting Route Handlers](../../app/api/courses/) create weekly occurrences
in one transaction and update a single occurrence by its ID. Input dates and
times use the Europe/Bucharest wall clock, with a maximum span of 366 days
per series. PostgreSQL stores the resulting instants as `timestamptz`.
An unused time during the spring clock change is rejected. A repeated time
during the autumn clock change is interpreted as standard time.

## Configuration
The root npm manifest and lockfile define the Node.js application and the
Supabase CLI version. The local service configuration lives in `supabase/config.jsonc`.
The Compose quickstart uses `.env.example` for the exposed app port and
generates the Auth signing credentials in the local database. PostgreSQL uses
a private socket volume. The gateway and bootstrap service are available only
to containers on the Compose network.

## Build, deploy, runtime
Next.js builds and runs on Node.js 22. Compose waits for Auth, applies the
repository migrations, and then starts the data API and app. The CLI stack
remains the integration test target under D-012.
See the [deployment guide](../DEPLOY.md) for hosted configuration and verification.

## Boundaries
The demo uses an administrator-created Auth account. University sign-in remains
open under [Q-006](OPEN-QUESTIONS.md#q-006--which-university-identity-provider-can-the-pilot-use).


## Offline attendance synchronization

The [page proxy](../../proxy.ts) restores a missing offline scope for a verified instructor. During online preparation the [local store](../../app/attendance/local-store.ts) refreshes the offline page after downloading its assets. The [service worker](../../public/sw.js) serves the cached page when navigation fails. The local store keeps unsent changes in a separate IndexedDB store. The [synchronizer](../../app/attendance/sync-status.tsx) verifies the signed-in instructor before retrieving that instructor's queue. The [meeting transaction](../../app/attendance/sync.ts) checks assignment, applies the original receipt time to pending scans and journals manual changes. An open second session waits for its own closure or expiry while another session is active online. The [reconciliation view](../../supabase/migrations/20270102140000_offline_reconciliation.sql) combines evidence for independently prepared sessions. The [shared meeting query](../../app/attendance/outcomes.ts) applies reopening rules to the result. The [correction handler](../../app/attendance/roster.ts) journals decisions against the evidence version, preserving both original records. Manual recovery records a correction without assigning attendance to other students.
