# Decisions — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved` (obey) · `proposed` (do not
> build on it) · `superseded-by <ID>` (kept to explain old code).
> Adding or changing an entry needs the user's OK (AGENTS.md → The gate).
<!-- graffino-agentic:end -->

## Index
**53 decisions** · 50 approved · 0 proposed · 3 superseded

- [D-001 · One Next.js application on Vercel](#d-001--one-nextjs-application-on-vercel)
- [D-002 · Managed PostgreSQL, Auth, and private Storage on Supabase](#d-002--managed-postgresql-auth-and-private-storage-on-supabase)
- [D-003 · Docker Engine for development and CI](DECISIONS-SUPERSEDED.md#d-003--docker-engine-for-development-and-ci) · _superseded-by D-012_
- [D-004 · Count late arrivals as present at Rețele locale](#d-004--count-late-arrivals-as-present-at-rețele-locale)
- [D-005 · Allow one lab absence per semester at Rețele locale](#d-005--allow-one-lab-absence-per-semester-at-rețele-locale)
- [D-006 · Record early departures at Rețele locale through instructor review](#d-006--record-early-departures-at-rețele-locale-through-instructor-review)
- [D-007 · Import the roster and export the attendance report in Excel at Rețele locale](#d-007--import-the-roster-and-export-the-attendance-report-in-excel-at-rețele-locale)
- [D-008 · Limit access to the initial course scheduling workflow](#d-008--limit-access-to-the-initial-course-scheduling-workflow)
- [D-009 · Schedule weekly meetings and reschedule individual occurrences](#d-009--schedule-weekly-meetings-and-reschedule-individual-occurrences)
- [D-010 · Keep roster students whose accounts are pending](#d-010--keep-roster-students-whose-accounts-are-pending)
- [D-011 · Repeat an unchanged roster import and reject enrollment conflicts](#d-011--repeat-an-unchanged-roster-import-and-reject-enrollment-conflicts)
- [D-012 · Docker Compose quickstart and Supabase CLI for development and CI](#d-012--docker-compose-quickstart-and-supabase-cli-for-development-and-ci)
- [D-013 · Online attendance sessions and rotating codes](#d-013--online-attendance-sessions-and-rotating-codes)
- [D-014 · Academic Modern interface with Midnight Indigo](#d-014--academic-modern-interface-with-midnight-indigo)
- [D-015 · Explain advisory scores in expandable instructor roster rows](decisions/fraud-review.md#d-015--explain-advisory-scores-in-expandable-instructor-roster-rows)
- [D-016 · Limit browser pseudonyms to one attendance session](decisions/fraud-review.md#d-016--limit-browser-pseudonyms-to-one-attendance-session)
- [D-017 · Explain shared browser profiles and rapid check-ins separately](decisions/fraud-review.md#d-017--explain-shared-browser-profiles-and-rapid-check-ins-separately)
- [D-018 · Pseudonymize network prefixes and IP countries for synthetic check-ins](decisions/fraud-review.md#d-018--pseudonymize-network-prefixes-and-ip-countries-for-synthetic-check-ins)
- [D-019 · Report network divergence once per code generation](decisions/fraud-review.md#d-019--report-network-divergence-once-per-code-generation)
- [D-020 · Ask for optional location per session and retain only the classification](decisions/fraud-review.md#d-020--ask-for-optional-location-per-session-and-retain-only-the-classification) · _superseded-by D-050_
- [D-021 · Restrict fraud review to assigned instructors and explain decisions to students](decisions/fraud-review.md#d-021--restrict-fraud-review-to-assigned-instructors-and-explain-decisions-to-students)
- [D-022 · Require a reason and preserve history for manual attendance corrections](decisions/fraud-review.md#d-022--require-a-reason-and-preserve-history-for-manual-attendance-corrections)
- [D-023 · Defer validation when only the instructor is offline](#d-023--defer-validation-when-only-the-instructor-is-offline)
- [D-024 · Select a reason for manual attendance changes](decisions/fraud-review.md#d-024--select-a-reason-for-manual-attendance-changes)
- [D-025 · Merge offline sessions and review conflicting attendance](#d-025--merge-offline-sessions-and-review-conflicting-attendance)
- [D-026 · Keep scoring settings fixed for instructors and explain priority](decisions/fraud-review.md#d-026--keep-scoring-settings-fixed-for-instructors-and-explain-priority)
- [D-027 · Generate accessible review explanations from predefined templates](decisions/fraud-review.md#d-027--generate-accessible-review-explanations-from-predefined-templates)
- [D-028 · Organize instructor review information in progressive disclosure levels](decisions/fraud-review.md#d-028--organize-instructor-review-information-in-progressive-disclosure-levels)
- [D-029 · Filter the instructor roster by attendance and review status](decisions/fraud-review.md#d-029--filter-the-instructor-roster-by-attendance-and-review-status)
- [D-030 · Present review priorities and data availability with accessible semantic labels](decisions/fraud-review.md#d-030--present-review-priorities-and-data-availability-with-accessible-semantic-labels)
- [D-031 · Change the absence filter when attendance closes](decisions/fraud-review.md#d-031--change-the-absence-filter-when-attendance-closes)
- [D-032 · Filter unresolved reviews by priority and instructor outcome](decisions/fraud-review.md#d-032--filter-unresolved-reviews-by-priority-and-instructor-outcome)
- [D-033 · Classify review availability by essential checks](decisions/fraud-review.md#d-033--classify-review-availability-by-essential-checks)
- [D-034 · Start authorized review checks automatically for every session](decisions/fraud-review.md#d-034--start-authorized-review-checks-automatically-for-every-session)
- [D-035 · Hide review controls when no checks are authorized](decisions/fraud-review.md#d-035--hide-review-controls-when-no-checks-are-authorized)
- [D-036 · Cap review scores and assign four priority bands](decisions/fraud-review.md#d-036--cap-review-scores-and-assign-four-priority-bands)
- [D-037 · Assign 40 points for a shared browser profile](decisions/fraud-review.md#d-037--assign-40-points-for-a-shared-browser-profile)
- [D-038 · Add 20 points for rapid check-ins on a shared browser profile](decisions/fraud-review.md#d-038--add-20-points-for-rapid-check-ins-on-a-shared-browser-profile)
- [D-039 · Assign 10 points once per session for a stale code](decisions/fraud-review.md#d-039--assign-10-points-once-per-session-for-a-stale-code)
- [D-040 · Assign 15 points for repeated invalid code attempts](decisions/fraud-review.md#d-040--assign-15-points-for-repeated-invalid-code-attempts)
- [D-041 · Assign 50 points for an outside-campus classification](decisions/fraud-review.md#d-041--assign-50-points-for-an-outside-campus-classification) · _superseded-by D-050_
- [D-042 · Report geographic divergence as session context only](decisions/fraud-review.md#d-042--report-geographic-divergence-as-session-context-only)
- [D-043 · Sum eligible contributions and explain score capping](decisions/fraud-review.md#d-043--sum-eligible-contributions-and-explain-score-capping)
- [D-044 · Confirm false positives per signal when dismissing a suspicion](decisions/fraud-review.md#d-044--confirm-false-positives-per-signal-when-dismissing-a-suspicion)
- [D-045 · Show pilot false positive rates in optional signal details](decisions/fraud-review.md#d-045--show-pilot-false-positive-rates-in-optional-signal-details)
- [D-046 · Calculate false positive rates per signal](decisions/fraud-review.md#d-046--calculate-false-positive-rates-per-signal)
- [D-047 · Identify each student submission across automatic retries](decisions/fraud-review.md#d-047--identify-each-student-submission-across-automatic-retries)
- [D-048 · Update review scores live and recompute at session close](decisions/fraud-review.md#d-048--update-review-scores-live-and-recompute-at-session-close)
- [D-049 · Reopen dismissed reviews only for new individual signals](decisions/fraud-review.md#d-049--reopen-dismissed-reviews-only-for-new-individual-signals)
- [D-050 · Score uncertain lab distance separately from outside campus](decisions/fraud-review.md#d-050--score-uncertain-lab-distance-separately-from-outside-campus)
- [D-051 · Center the lab radius on the scheduled building](decisions/fraud-review.md#d-051--center-the-lab-radius-on-the-scheduled-building)
- [D-052 · Let instructors propose buildings for administrator approval](decisions/fraud-review.md#d-052--let-instructors-propose-buildings-for-administrator-approval)
- [D-053 · Skip location checks for a meeting moved to an unapproved building](decisions/fraud-review.md#d-053--skip-location-checks-for-a-meeting-moved-to-an-unapproved-building)

## D-001 · One Next.js application on Vercel
- **Status:** approved
- **Date:** 2026-12-07
- **Confirmed:** 2026-12-24
- **Rule:** Use one Next.js App Router application with TypeScript, React for the installable PWA, and Node.js Route Handlers for the application API. Deploy it on Vercel. Use a service worker, IndexedDB, and Web Crypto for the instructor's offline session flow.
- **Why:** One application keeps the interface and API together on the same HTTPS origin. The instructor can display rotating codes through a connection outage and synchronize the session when connectivity returns.
- **Rejected:** None recorded.
- **Evidence:** Project owner approval on 2026-12-07 and project requirements [F-02, F-07, T-04, L-01](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-002 · Managed PostgreSQL, Auth, and private Storage on Supabase
- **Status:** approved
- **Date:** 2026-12-07
- **Confirmed:** 2026-12-24
- **Rule:** Use Supabase for managed PostgreSQL, Auth, and private Storage. Version database changes as SQL migrations. Manage authentication sessions through the Next.js server and enforce role and course access on the server and through PostgreSQL policies. Enforce one check-in per student per session in PostgreSQL.
- **Why:** Relational data and database constraints support consistent attendance, audit history, and reports. Managed Auth and private file storage support university sign-in and controlled access to absence documents.
- **Rejected:** None recorded.
- **Evidence:** Project owner approval on 2026-12-07 and P42 requirements [F-01, F-03, F-05, F-06, F-08, T-03](../REQUIREMENTS.md). The university identity provider is tracked in [Q-006](OPEN-QUESTIONS.md#q-006--which-university-identity-provider-can-the-pilot-use).
- **Source:** user · confidence high

## D-004 · Count late arrivals as present at Rețele locale
- **Status:** approved
- **Date:** 2026-12-09
- **Confirmed:** 2026-12-21
- **Rule:** A student who arrives more than ten minutes late to the Rețele locale lab still counts as present. Record a valid check-in for such an arrival as late and include it in the attendance total. Apply the course's validation window to the check-in.
- **Why:** The instructor confirmed that lateness above ten minutes still counts as presence. The separate marker preserves the arrival information required by F-03.
- **Evidence:** The instructor's [email answer 9](../../INTERVIEW.md#email-answer-9) and project owner approval on 2026-12-09. Classification at exactly ten minutes and the session closing time remain in [Q-003](OPEN-QUESTIONS.md#q-003--which-attendance-rules-approvals-and-export-format-apply-to-the-real-course).
- **Source:** user and instructor interview · confidence high

## D-005 · Allow one lab absence per semester at Rețele locale
- **Status:** approved
- **Date:** 2026-12-09
- **Confirmed:** 2026-12-09
- **Rule:** Allow one absence per semester at Rețele locale. Calculate the minimum attendance from the lab meetings that actually take place. With 14 meetings held, students need 13 presences.
- **Why:** Holidays and other cancellations can reduce the meeting count. The one-absence allowance remains the basis for the calculation.
- **Evidence:** The instructor's [email answer 6](../../INTERVIEW.md#email-answer-6) and project owner approval on 2026-12-09. The treatment of justified absences and makeups remains in [Q-003](OPEN-QUESTIONS.md#q-003--which-attendance-rules-approvals-and-export-format-apply-to-the-real-course).
- **Source:** user and instructor interview · confidence high

## D-006 · Record early departures at Rețele locale through instructor review
- **Status:** approved
- **Date:** 2026-12-09
- **Confirmed:** 2026-12-09
- **Rule:** When the Rețele locale instructor permits an occasional early departure, count the student as present if they attended at least half the lab. For recurring early departures, the instructor records an absence unless the student attends the entire lab. Record the outcome through the instructor's manual attendance correction.
- **Why:** The instructor applies different attendance conditions to occasional and recurring early departures. A manual correction lets the instructor apply these conditions to the observed attendance.
- **Evidence:** The instructor's [email answer 4](../../INTERVIEW.md#email-answer-4) and project owner approval on 2026-12-09. Tracking attended time and deciding what counts as recurring remain in [Q-003](OPEN-QUESTIONS.md#q-003--which-attendance-rules-approvals-and-export-format-apply-to-the-real-course).
- **Source:** user and instructor interview · confidence high

## D-007 · Import the roster and export the attendance report in Excel at Rețele locale
- **Status:** approved
- **Date:** 2026-12-10
- **Confirmed:** 2026-12-21
- **Rule:** Let the Rețele locale lab instructor import the student roster from an Excel workbook at the start of the term and export the semester's attendance report as an Excel workbook at the end. The lab instructor gives the exported report to the course instructor.
- **Why:** The lab instructor starts with an existing Excel roster and needs a report she can pass to the course instructor at the end of the semester.
- **Rejected:** None recorded.
- **Evidence:** Project owner confirmation on 2026-12-10. The [instructor interview](../../INTERVIEW.md#current-attendance-and-roster-workflow) describes the source roster. The import and export layouts remain in Q-007 and Q-003 respectively in [Open questions](OPEN-QUESTIONS.md). See [F-01, F-06 and DOD-04](../REQUIREMENTS.md).
- **Source:** user and instructor interview · confidence high

## D-008 · Limit access to the initial course scheduling workflow
- **Status:** approved
- **Date:** 2026-12-11
- **Confirmed:** 2026-12-21
- **Rule:** An Admin sets up courses and groups and assigns instructors. An Instructor can manage meetings in assigned courses. A Student can see meetings for their enrolled groups. Secretariat access is deferred to the absence excuse workflow.
- **Why:** Course and group membership define which scheduling data each role needs in the first delivery.
- **Evidence:** Project owner approval of the [issue #5](https://github.com/AlexBarac7/CourseAttendance/issues/5) implementation plan on 2026-12-11.
- **Source:** user · confidence high

## D-009 · Schedule weekly meetings and reschedule individual occurrences
- **Status:** approved
- **Date:** 2026-12-11
- **Confirmed:** 2026-12-21
- **Rule:** An assigned instructor can create a weekly meeting series with an end date and reschedule a single occurrence independently of the rest of the series and the group enrollments.
- **Why:** The first scheduling workflow covers the recurring lab and a change to an individual meeting.
- **Evidence:** Project owner approval of the [issue #5](https://github.com/AlexBarac7/CourseAttendance/issues/5) implementation plan on 2026-12-11.
- **Source:** user · confidence high

## D-010 · Keep roster students whose accounts are pending
- **Status:** approved
- **Date:** 2026-12-11
- **Confirmed:** 2026-12-21
- **Rule:** The instructor can import the ISM roster before students have accounts. Keep unmatched students on the course roster. For the demo, associate an existing Student account when its confirmed email uniquely matches the roster entry. Only the associated student account receives access to the group's timetable.
- **Why:** The instructor can prepare the group roster independently of account setup. Group access still requires a verified identity.
- **Evidence:** Project owner approval of the [issue #7](https://github.com/AlexBarac7/CourseAttendance/issues/7) implementation plan on 2026-12-11. University sign-in remains in [Q-006](OPEN-QUESTIONS.md#q-006--which-university-identity-provider-can-the-pilot-use).
- **Source:** user · confidence high

## D-011 · Repeat an unchanged roster import and reject enrollment conflicts
- **Status:** approved
- **Date:** 2026-12-11
- **Confirmed:** 2026-12-21
- **Rule:** Reimporting an unchanged roster creates no duplicates. If a row changes the email or subgroup of an existing roster student, report the conflict and reject the entire import before saving.
- **Why:** An instructor can retry an upload while changes that affect identity or group access remain explicit.
- **Evidence:** Project owner approval of the [issue #7](https://github.com/AlexBarac7/CourseAttendance/issues/7) implementation plan on 2026-12-11.
- **Source:** user · confidence high


## D-012 · Docker Compose quickstart and Supabase CLI for development and CI
- **Status:** approved
- **Date:** 2026-12-11
- **Confirmed:** 2026-12-24
- **Rule:** Provide a local Docker Compose quickstart for evaluation that starts Next.js and the local Supabase services used by the app and applies the versioned SQL migrations. Keep the Supabase CLI workflow for developing migrations and for real PostgreSQL in GitHub Actions. Use GitHub Actions for automated production migrations, Vercel deployment, and smoke tests. Use Vitest for application tests, Playwright for browser tests, and k6 for the documented check-in load test.
- **Why:** Evaluators need a repeatable Docker startup documented with environment examples and architecture. The CLI continues to reproduce the project schema and behavior in CI.
- **Evidence:** Project owner supplied the Docker Compose and README requirements and approved the replacement of D-003 on 2026-12-11.
- **Source:** user · confidence high

## D-013 · Online attendance sessions and rotating codes
- **Status:** approved
- **Date:** 2026-12-21
- **Confirmed:** 2026-12-24
- **Rule:** An assigned instructor opens one active online session per meeting and chooses its duration in minutes, defaulting to 30. Close manually or on expiry from opening. The instructor sees the full roster, status and time. A separate projection shows a QR and six digit manual code without names. Rotate every ten seconds using HMAC SHA256 with a per session secret. Accept the previous, current and next windows against server time. Only an enrolled student can register, once per session. Exactly ten minutes from the scheduled start counts as on time. Later valid arrivals count as present with a late marker.
- **Why:** The instructor controls the attendance interval independently of the timetable. The scheduled start keeps the lateness rule stable when attendance starts late.
- **Evidence:** Project owner approval of the online attendance plan and D-013 on 2026-12-21. See [F-02, F-03, T-01 and T-03](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-014 · Academic Modern interface with Midnight Indigo
- **Status:** approved
- **Date:** 2026-12-21
- **Confirmed:** 2026-12-21
- **Rule:** Use the Midnight Indigo [design tokens](../../app/globals.css), Geist, Lucide, reusable components and role-specific responsive navigation. Use a dark sign-in screen, a navy instructor sidebar with a light workspace, mobile bottom navigation for students and a dedicated projection without global navigation. The student scan shortcut opens active sessions for explicit selection.
- **Why:** Consistent controls and clear hierarchy keep attendance actions accessible across classroom and phone screens.
- **Evidence:** Project owner approval of the [Academic Modern design](../design/README.md) and implementation plan on 2026-12-21.
- **Source:** user · confidence high

## D-023 · Defer validation when only the instructor is offline
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** When the instructor starts a session offline and displays locally generated rotating codes, store online students' check-in attempts on the server as pending validation. Automatically synchronize the session when the app on the original device can reach the server again, even after class, and validate the pending attempts. If synchronization becomes impossible, the assigned instructor can review the stored attempts and manually confirm attendance with a reason and history under D-022. Never automatically mark a student absent solely because the instructor was offline. Show students whether validation is pending, attendance is confirmed, or attendance was rejected with an explanation.
- **Why:** Students can submit attempts during the outage and the instructor can review them even if the local session is lost.
- **Evidence:** Project owner approval of deferred validation and manual fallback on 2026-12-28. See [Q-005](OPEN-QUESTIONS.md#q-005--what-should-student-check-in-do-while-the-instructor-is-offline) for remaining offline scenarios.
- **Source:** user · confidence high

## D-025 · Merge offline sessions and review conflicting attendance
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** When two offline sessions synchronize for the same meeting, automatically combine compatible attendance records without counting a student twice. Send only contradictory records to the assigned instructor for resolution. Preserve the history of both sessions.
- **Why:** Compatible records survive synchronization while the instructor decides ambiguous outcomes.
- **Evidence:** Project owner approval of option C on 2026-12-28. See [T-04](../REQUIREMENTS.md).
- **Source:** user · confidence high

## Finding and updating decisions

The index links each ID and title to its full entry. Some entries appear above.
Others live in topic files under [decisions/](decisions/), such as
[Fraud review](decisions/fraud-review.md). Only approved decisions apply.
The [superseded archive](DECISIONS-SUPERSEDED.md) explains earlier choices.
Follow the replacement ID to find the current rule.

After adding or moving an entry, run `python3 docs/agents/tools/ledger-lint.py --fix`
from the repository root. It rebuilds the links and counts from the entries.
Keep each description in one place and leave this guide at the end of the file.
