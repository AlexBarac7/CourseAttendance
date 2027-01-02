# Decisions superseded — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> Decisions that no longer apply. **Never obeyed**; read only to explain old code or a
> past choice. Each points to the entry that replaced it. `ledger-lint.py --fix`
> keeps this file in sync: superseded entries move here from `DECISIONS.md`, and
> their index lines move here from its index.
<!-- graffino-agentic:end -->

## Index
- D-003 · Docker Engine for development and CI · _superseded-by D-012_
- D-014 · Academic Modern interface with Midnight Indigo · _superseded-by D-086_
- D-054 · Show an attendance dashboard on the student home page · _superseded-by D-086_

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

## D-014 · Academic Modern interface with Midnight Indigo
- **Status:** superseded-by D-086
- **Date:** 2026-12-21
- **Confirmed:** 2026-12-21
- **Rule:** Use the Midnight Indigo [design tokens](../../app/globals.css), Geist, Lucide, reusable components and role-specific responsive navigation. Use a dark sign-in screen, a navy instructor sidebar with a light workspace, mobile bottom navigation for students and a dedicated projection without global navigation. The student scan shortcut opens active sessions for explicit selection.
- **Why:** Consistent controls and clear hierarchy keep attendance actions accessible across classroom and phone screens.
- **Evidence:** Project owner approval of the [Academic Modern design](../design/README.md) and implementation plan on 2026-12-21.
- **Source:** user · confidence high

## D-054 · Show an attendance dashboard on the student home page
- **Status:** superseded-by D-086
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Give students an overview of their attendance, highlight courses where they risk falling short of the attendance requirement, show upcoming meetings for their enrolled groups and provide access to their detailed attendance for each course. Preserve the active-session selection flow in D-014. Base warnings on confirmed course rules.
- **Why:** Students can see which courses need attention and when their next meetings take place without opening every course.
- **Evidence:** Project owner approval of student home page option C on 2026-12-28. See [Q-003](OPEN-QUESTIONS.md#q-003--which-attendance-rules-approvals-and-export-format-apply-to-the-real-course) for outstanding policy and warning criteria.
- **Source:** user · confidence high
