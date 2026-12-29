# Decisions superseded — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> Decisions that no longer apply. **Never obeyed**; read only to explain old code or a
> past choice. Each points to the entry that replaced it. `ledger-lint.py --fix`
> keeps this file in sync: superseded entries move here from `DECISIONS.md`, and
> their index lines move here from its index.
<!-- graffino-agentic:end -->

## Index
- D-003 · Docker Engine for development and CI · _superseded-by D-012_

### [Fraud review](decisions/fraud-review.md)
- D-020 · Ask for optional location per session and retain only the classification · _superseded-by D-050_
- D-031 · Change the absence filter when attendance closes · _superseded-by D-070_
- D-041 · Assign 50 points for an outside-campus classification · _superseded-by D-050_

---

## D-003 · Docker Engine for development and CI
- **Status:** superseded-by D-012
- **Date:** 2026-12-07
- **Rule:** Use Docker Engine and the Supabase CLI to run the local Supabase stack. Use GitHub Actions for checks with real PostgreSQL and for the automated production migrations, Vercel deployment, and smoke test. Use Vitest for application tests, Playwright for browser tests, and k6 for the documented check-in load test.
- **Why:** Real PostgreSQL lets the project verify concurrent writes, access policies, and migrations in a repeatable environment. The test tools cover simulated time, browser flows, and the required request burst.
- **Rejected:** None recorded.
- **Evidence:** Project owner approval on 2026-12-07 and project requirements [T-01, T-03, T-04, L-01, L-03](../REQUIREMENTS.md).
- **Source:** user · confidence high
