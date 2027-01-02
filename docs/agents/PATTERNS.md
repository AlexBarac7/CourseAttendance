# Patterns — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · Verify database health with a bounded query · approved
- PATTERN-002 · Carry the verified user identity into course database operations · approved
- PATTERN-003 · Validate and commit a course import as one operation · approved
- PATTERN-004 · Gate application startup on migrations · approved
- PATTERN-005 · Coordinate concurrent attendance writes and closure · approved
- PATTERN-006 · Keep navigation separate from access enforcement · approved
- PATTERN-007 · Serialize production migrations and deployment · approved
- PATTERN-008 · Check the evidence version before saving a review · candidate
- PATTERN-009 · Cache the offline screen separately from the roster · candidate
- PATTERN-010 · Share the rotation rules between server and browser · candidate
- PATTERN-011 · Acknowledge the synchronized queue revision · candidate
- PATTERN-012 · Bind a meeting decision to both source histories · candidate
- PATTERN-013 · Replace an offline page only after its assets are available · candidate

## PATTERN-001 · Verify database health with a bounded query
- **Status:** approved
- **Confirmed:** 2026-12-28
- **When:** A public health endpoint must report PostgreSQL availability.
- **How:** Run a lightweight query against the configured database with a bounded wait. Prevent caching and return a generic failure status when the query fails.
- **Why:** The check measures database connectivity on each request and keeps connection details private.
- **Example:** [Health handler](../../app/api/health/route.ts) and [Playwright checks](../../tests/demo.spec.ts).

## PATTERN-002 · Carry the verified user identity into course database operations
- **Status:** approved
- **Confirmed:** 2026-12-28
- **When:** A Next.js Route Handler reads or writes data scoped to a course or group.
- **How:** Verify the Supabase session and authorized scope on the server. Send database requests through the same user-scoped client so PostgreSQL applies row policies. Use an invoker function for an operation that needs an atomic write across several rows.
- **Why:** Server responses can distinguish authentication and authorization failures, and database policies enforce the same access boundary for direct requests.
- **Example:** [Scheduling access](../../app/api/courses/access.ts), [migration](../../supabase/migrations/20261211110817_course_scheduling.sql) and [integration tests](../../tests/scheduling.spec.ts).

## PATTERN-003 · Validate and commit a course import as one operation
- **Status:** approved
- **Confirmed:** 2026-12-28
- **When:** An assigned instructor imports a file that adds records for a course.
- **How:** Authorize the course before reading the upload. Bound file and parser sizes, validate rows on the server, and recheck identity, scope, and persisted conflicts in PostgreSQL before the transaction writes. Report a row number without echoing its contents in errors.
- **Why:** Partial imports, retries, and concurrent imports can otherwise leave a roster and its access grants out of sync.
- **Example:** [Import route](../../app/api/courses/[courseId]/roster/route.ts), [migration](../../supabase/migrations/20261211122749_excel_roster_import.sql), and [integration tests](../../tests/scheduling.spec.ts).

## PATTERN-004 · Gate application startup on migrations
- **Status:** approved
- **Confirmed:** 2026-12-28
- **When:** A local Compose stack starts application services against a persistent database volume.
- **How:** Wait for the database and authentication readiness checks, then apply the same versioned application migrations used by CI. Start the data API and app only after the migration service succeeds.
- **Why:** The first reachable application process can use the expected schema, with the migration history making restarts repeatable.
- **Example:** [Compose quickstart](../../compose.yaml) and [migration runner](../../docker/migrate.mjs).

## PATTERN-005 · Coordinate concurrent attendance writes and closure
- **Status:** approved
- **Confirmed:** 2026-12-28
- **When:** Multiple requests can record the same student's presence while the instructor closes the session.
- **How:** Lock the session for shared reading during validation and for exclusive access on closure. Serialize retries for the same student and session with a transaction advisory lock, return the existing result and enforce uniqueness in PostgreSQL.
- **Why:** Different students can check in concurrently while retries and closure have a consistent order.
- **Example:** [Attendance transactions](../../app/attendance/server.ts) and [concurrency tests](../../tests/attendance.spec.ts).

## PATTERN-006 · Keep navigation separate from access enforcement
- **Status:** approved
- **Confirmed:** 2026-12-28
- **When:** Multiple authenticated pages share role-specific navigation.
- **How:** Read the role on the server for presentation, pass it to the shared shell and keep authorization in the existing server handlers and database policies. Mount the shell only on pages that need it.
- **Why:** The projection can omit navigation entirely while protected requests retain their checks.
- **Example:** [Timetable](../../app/orar/page.tsx) and [shared shell](../../app/components/layout/app-shell.tsx).

## PATTERN-007 · Serialize production migrations and deployment
- **Status:** approved
- **Confirmed:** 2026-12-28
- **When:** An application release depends on hosted database migrations.
- **How:** Wait for CI, serialize production jobs, check the current branch revision, apply pending migrations, deploy that checkout and test public endpoints.
- **Why:** An older retry could replace a newer release or publish code before its schema is ready.
- **Example:** [Production job](../../.github/workflows/ci.yml) and [public checks](../../tests/demo.spec.ts).

## PATTERN-008 · Check the evidence version before saving a review
- **Status:** candidate
- **When:** A decision may race with new evidence or a second instructor decision.
- **How:** Return an opaque version derived from the session, subject, observations and history. Recompute it under the session lock after verifying assignment. Reject stale submissions and refresh the view.
- **Why:** An instructor should decide on the evidence they saw. A delayed request must not overwrite a later decision.
- **Example:** [Review handler](../../app/attendance/review.ts) and [concurrent dismissal test](../../tests/attendance.spec.ts).

## PATTERN-009 · Cache the offline screen separately from the roster
- **Status:** candidate
- **When:** An instructor needs a protected screen after losing connectivity.
- **How:** Cache a static screen without personal data. Store the authorized snapshot in IndexedDB and show readiness only after the cache is ready and the transaction commits. Check the sign-in scope and local meeting date before rendering.
- **Why:** The fallback can reopen without caching authenticated responses or displaying a previous account's roster.
- **Example:** [Preparation](../../app/orar/offline.tsx), [worker](../../public/sw.js) and [offline tests](../../tests/offline.spec.ts).

## PATTERN-010 · Share the rotation rules between server and browser
- **Status:** candidate
- **When:** The same session must produce matching codes in Node.js and Web Crypto.
- **How:** Share the window length, counter encoding and digit extraction. Use each runtime's HMAC implementation and compare both outputs at simulated boundaries.
- **Why:** Matching rules let the server validate a locally displayed code without changing the existing check-in protocol.
- **Example:** [Local rotation](../../app/attendance/local-code.ts), [server rotation](../../app/attendance/code.ts) and [parity tests](../../tests/attendance-code.test.ts).

## PATTERN-011 · Acknowledge the synchronized queue revision
- **Status:** candidate
- **When:** Several tabs can edit the same offline session while a request is in flight.
- **How:** Store the queue and cached roster in separate stores in one IndexedDB transaction. Give each edit a stable identifier and update the queue revision. Deduplicate edits in the meeting transaction. Delete only the revision acknowledged by the server.
- **Why:** A lost response can be retried, and a delayed response cannot erase a newer edit.
- **Example:** [Local queue](../../app/attendance/local-store.ts) and [meeting transaction](../../app/attendance/sync.ts).

## PATTERN-012 · Bind a meeting decision to both source histories
- **Status:** candidate
- **When:** A decision resolves contradictory records from independent offline sessions.
- **How:** Derive a stable evidence version from both sources in a fixed order. Lock the meeting, verify the roster version and append the decision to the correction journal. Apply the decision only to its matching evidence.
- **Why:** A delayed decision cannot silently replace newly synchronized evidence, and later corrections remain traceable.
- **Example:** [Reconciliation view](../../supabase/migrations/20270102140000_offline_reconciliation.sql) and [corrections](../../app/attendance/roster.ts).

## PATTERN-013 · Replace an offline page only after its assets are available
- **Status:** candidate
- **When:** The application page can change between releases while the service worker stays identical.
- **How:** Check the offline HTML during online preparation. Download its static assets before replacing the cached page. Keep the last complete page when a refresh fails.
- **Why:** A failed refresh leaves an available offline screen, and a successful release can update the screen without changing the worker script.
- **Example:** [Offline preparation](../../app/attendance/local-store.ts) and [release regression tests](../../tests/offline.spec.ts).
