# Decisions — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved` (obey) · `proposed` (do not
> build on it) · `superseded-by <ID>` (kept to explain old code).
> Adding or changing an entry needs the user's OK (AGENTS.md → The gate).
<!-- graffino-agentic:end -->

## Index
- D-001 · One Next.js application on Vercel
- D-002 · Managed PostgreSQL, Auth, and private Storage on Supabase
- D-003 · Docker Engine for development and CI

## D-001 · One Next.js application on Vercel
- **Status:** approved
- **Date:** 2026-12-07
- **Confirmed:** 2026-12-07
- **Rule:** Use one Next.js App Router application with TypeScript, React for the installable PWA, and Node.js Route Handlers for the application API. Deploy it on Vercel. Use a service worker, IndexedDB, and Web Crypto for the instructor's offline session flow.
- **Why:** One application keeps the interface and API together on the same HTTPS origin. The instructor can display rotating codes through a connection outage and synchronize the session when connectivity returns.
- **Rejected:** None recorded.
- **Evidence:** Project owner approval on 2026-12-07 and project requirements [F-02, F-07, T-04, L-01](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-002 · Managed PostgreSQL, Auth, and private Storage on Supabase
- **Status:** approved
- **Date:** 2026-12-07
- **Confirmed:** 2026-12-07
- **Rule:** Use Supabase for managed PostgreSQL, Auth, and private Storage. Version database changes as SQL migrations. Manage authentication sessions through the Next.js server and enforce role and course access on the server and through PostgreSQL policies. Enforce one check-in per student per session in PostgreSQL.
- **Why:** Relational data and database constraints support consistent attendance, audit history, and reports. Managed Auth and private file storage support university sign-in and controlled access to absence documents.
- **Rejected:** None recorded.
- **Evidence:** Project owner approval on 2026-12-07 and P42 requirements [F-01, F-03, F-05, F-06, F-08, T-03](../REQUIREMENTS.md). The university identity provider is tracked in [Q-006](OPEN-QUESTIONS.md#q-006--which-university-identity-provider-can-the-pilot-use).
- **Source:** user · confidence high

## D-003 · Docker Engine for development and CI
- **Status:** approved
- **Date:** 2026-12-07
- **Confirmed:** 2026-12-07
- **Rule:** Use Docker Engine and the Supabase CLI to run the local Supabase stack. Use GitHub Actions for checks with real PostgreSQL and for the automated production migrations, Vercel deployment, and smoke test. Use Vitest for application tests, Playwright for browser tests, and k6 for the documented check-in load test.
- **Why:** Real PostgreSQL lets the project verify concurrent writes, access policies, and migrations in a repeatable environment. The test tools cover simulated time, browser flows, and the required request burst.
- **Rejected:** None recorded.
- **Evidence:** Project owner approval on 2026-12-07 and project requirements [T-01, T-03, T-04, L-01, L-03](../REQUIREMENTS.md).
- **Source:** user · confidence high
