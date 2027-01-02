# Decisions — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved` (obey) · `proposed` (do not
> build on it) · `superseded-by <ID>` (kept to explain old code).
> Adding or changing an entry needs the user's OK (AGENTS.md → The gate).
<!-- graffino-agentic:end -->

## Index
**88 decisions** · 82 approved · 0 proposed · 6 superseded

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
- [D-014 · Academic Modern interface with Midnight Indigo](DECISIONS-SUPERSEDED.md#d-014--academic-modern-interface-with-midnight-indigo) · _superseded-by D-086_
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
- [D-031 · Change the absence filter when attendance closes](decisions/fraud-review.md#d-031--change-the-absence-filter-when-attendance-closes) · _superseded-by D-070_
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
- [D-054 · Show an attendance dashboard on the student home page](DECISIONS-SUPERSEDED.md#d-054--show-an-attendance-dashboard-on-the-student-home-page) · _superseded-by D-086_
- [D-055 · Show attendance warnings against each course absence limit](#d-055--show-attendance-warnings-against-each-course-absence-limit)
- [D-056 · Show student attendance history as a mobile list](#d-056--show-student-attendance-history-as-a-mobile-list)
- [D-057 · Start an absence excuse request from either student view](#d-057--start-an-absence-excuse-request-from-either-student-view)
- [D-058 · Require a supporting document and keep student notes optional](#d-058--require-a-supporting-document-and-keep-student-notes-optional)
- [D-059 · Accept camera photos and files for absence excuses](#d-059--accept-camera-photos-and-files-for-absence-excuses)
- [D-060 · Limit absence excuse requests to three files of up to 10 MB each](#d-060--limit-absence-excuse-requests-to-three-files-of-up-to-10-mb-each)
- [D-061 · Group absences from one course in a single excuse request](#d-061--group-absences-from-one-course-in-a-single-excuse-request)
- [D-062 · Review an excuse request as a whole or by absence](#d-062--review-an-excuse-request-as-a-whole-or-by-absence)
- [D-063 · Explain rejected absence excuses to students](#d-063--explain-rejected-absence-excuses-to-students)
- [D-064 · Revise and resubmit rejected absence excuses](#d-064--revise-and-resubmit-rejected-absence-excuses)
- [D-065 · Let students edit or cancel pending absence excuse requests](#d-065--let-students-edit-or-cancel-pending-absence-excuse-requests)
- [D-066 · Show five absence excuse request statuses](#d-066--show-five-absence-excuse-request-statuses)
- [D-067 · Count excused absences and makeup labs at Rețele locale](#d-067--count-excused-absences-and-makeup-labs-at-rețele-locale)
- [D-068 · Reserve excuse decisions for the lab instructor at Rețele locale](#d-068--reserve-excuse-decisions-for-the-lab-instructor-at-rețele-locale)
- [D-069 · Use one semester attendance workbook for both recipients](#d-069--use-one-semester-attendance-workbook-for-both-recipients)
- [D-070 · Keep earlier sessions unresolved for students added after closure](#d-070--keep-earlier-sessions-unresolved-for-students-added-after-closure)
- [D-071 · Preserve historical attendance when enrollment time is unknown](#d-071--preserve-historical-attendance-when-enrollment-time-is-unknown)
- [D-072 · Open individual course history from the instructor roster](#d-072--open-individual-course-history-from-the-instructor-roster)
- [D-073 · Count the latest instructor attendance change across reopened sessions](#d-073--count-the-latest-instructor-attendance-change-across-reopened-sessions)
- [D-074 · Help instructors find and continue pending reviews](#d-074--help-instructors-find-and-continue-pending-reviews)
- [D-075 · Score uncertain campus membership beyond the lab radius](decisions/fraud-review.md#d-075--score-uncertain-campus-membership-beyond-the-lab-radius)
- [D-076 · Keep one active excuse request per absence](#d-076--keep-one-active-excuse-request-per-absence)
- [D-077 · Preserve corrected attendance during pending excuse review](#d-077--preserve-corrected-attendance-during-pending-excuse-review)
- [D-078 · Keep semester attendance provisional until completion is confirmed](#d-078--keep-semester-attendance-provisional-until-completion-is-confirmed)
- [D-079 · Show current progress and select the confirmed reporting period](#d-079--show-current-progress-and-select-the-confirmed-reporting-period)
- [D-080 · Generate the shared attendance workbook on the server](#d-080--generate-the-shared-attendance-workbook-on-the-server)
- [D-081 · Limit offline attendance to current labs](#d-081--limit-offline-attendance-to-current-labs)
- [D-082 · Resolve contradictory offline attendance with the instructor](#d-082--resolve-contradictory-offline-attendance-with-the-instructor)
- [D-083 · Prepare a distinct attendance session per instructor device](#d-083--prepare-a-distinct-attendance-session-per-instructor-device)
- [D-084 · Require reconnection after a backwards clock change](#d-084--require-reconnection-after-a-backwards-clock-change)
- [D-085 · Open student check-in directly from the timetable](#d-085--open-student-check-in-directly-from-the-timetable)
- [D-086 · Separate student scanning from the timetable](#d-086--separate-student-scanning-from-the-timetable)
- [D-087 · Wait for closure of a second open offline session](#d-087--wait-for-closure-of-a-second-open-offline-session)
- [D-088 · Keep manual presence against a late scan](#d-088--keep-manual-presence-against-a-late-scan)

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

## D-055 · Show attendance warnings against each course absence limit
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** On the D-086 dashboard, show the counted absences against the confirmed course allowance. Use “Situație bună” (green), “Atenție” (yellow), “Limită atinsă” (orange) at the limit and “Limită depășită” (red) above it. Always include the text label. Do not infer exam ineligibility while rules for excuses and makeup labs remain unresolved.
- **Approved cases:** For allowances of two or more, show “Atenție” when exactly one permitted absence remains and “Situație bună” when more than one remains. With one allowed at Rețele locale under D-005, zero is green and the first absence reaches orange directly.
- **Why:** Students can distinguish using their last permitted absence from exceeding the limit.
- **Evidence:** Project owner approval of the four states and option A for the warning threshold on 2026-12-28.
- **Source:** user · confidence high

## D-056 · Show student attendance history as a mobile list
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** From the D-086 dashboard, show the student's attendance history for each course as a vertical list with the most recent meeting first. Show each meeting's date, scheduled time and attendance status without horizontal scrolling on a phone. Let students tap an entry to expand or collapse its details independently. Apply D-021 to check-in times, corrections and official reasons for changes.
- **Why:** Students can scan recent attendance on a small screen and open just the meeting they need.
- **Evidence:** Project owner approval of option A and the mobile usability requirement on 2026-12-28. See D-086 for student navigation.
- **Source:** user · confidence high

## D-057 · Start an absence excuse request from either student view
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Provide a dedicated “Motivări” page where students can select a course and absence, start a request and track their own submitted requests and statuses. Also offer “Solicită motivarea” directly on an absence in the D-056 attendance history. Open the same mobile-friendly form with the course and absence already selected when launched from history. Support document upload from either path.
- **Why:** Students can act on an absence as they find it or manage requests across courses in one place.
- **Evidence:** Project owner confirmation of both entry points on 2026-12-28. See [F-05](../REQUIREMENTS.md) and [Q-003](OPEN-QUESTIONS.md#q-003--which-attendance-rules-approvals-and-export-format-apply-to-the-real-course) for pending approval roles and attendance policy.
- **Source:** user · confidence high

## D-058 · Require a supporting document and keep student notes optional
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** In the shared D-057 form, require the course, the absence date and a supporting document. Offer optional notes and omit a separate reason field. Students can submit a complete request with blank notes from either entry point.
- **Why:** The document can already explain the absence. Students should not have to repeat personal or medical details.
- **Evidence:** Project owner approval of option C on 2026-12-28 for [F-05](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-059 · Accept camera photos and files for absence excuses
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** In the shared D-057 form, let students photograph a supporting document using the native camera on compatible devices, select an image from the gallery or upload a PDF. Accept JPEG, PNG and HEIC images. Keep file selection available when camera capture is unavailable. Store documents in private Supabase Storage under D-002 without a separate photo service.
- **Why:** Students can submit a photo from their phone without first converting it to PDF.
- **Evidence:** Project owner approval of option C on 2026-12-28 for [F-05](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-060 · Limit absence excuse requests to three files of up to 10 MB each
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Accept one to three supporting files per absence excuse request, each at most 10 MB. Apply these limits across all D-059 formats and both D-057 entry points.
- **Why:** Students can submit separate photos of a multi-page document without combining them into a PDF.
- **Evidence:** Project owner approval of option B on 2026-12-28 for [F-05](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-061 · Group absences from one course in a single excuse request
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Let students select one or more of their absences from a single course in the shared D-057 form. When starting from attendance history, preselect that absence and allow additional dates from the same course. Submit separate requests for different courses. Apply the D-060 attachment limits once per request.
- **Why:** Students can submit supporting documents once for several dates while reviewing each course separately.
- **Evidence:** Project owner approval of option B on 2026-12-28 for [F-05](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-062 · Review an excuse request as a whole or by absence
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Let an authorized reviewer approve all absences in a D-061 request in one action or reject them all in one action. Also allow the reviewer to approve or reject each absence individually within the same request.
- **Why:** A reviewer can handle routine requests quickly and give different outcomes when a document covers only some dates.
- **Evidence:** Project owner approval of option C on 2026-12-28 for [F-05](../REQUIREMENTS.md). Reviewer roles and effects on attendance eligibility remain open under Q-003.
- **Source:** user · confidence high

## D-063 · Explain rejected absence excuses to students
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Require the authorized reviewer to select a reason when rejecting a whole request or individual absences under D-062. Show the student which dates were rejected and the applicable reason and explanation. Allow optional notes for predefined reasons. Require an explanation for “Alt motiv”.
- **Options:** Offer “Document ilizibil”, “Document incomplet”, “Documentul nu acoperă data absenței”, “Document necorespunzător” and “Alt motiv”. Offer “Cerere depusă în afara termenului permis” only when the applicable course rules establish a submission deadline.
- **Why:** Students can identify the problem even when only some dates were rejected.
- **Evidence:** Project owner approval of option C on 2026-12-28 for [F-05](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-064 · Revise and resubmit rejected absence excuses
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Let students revise and resubmit their own rejected requests within any applicable course deadline. They can add or replace supporting documents under D-059 and D-060 and edit optional notes. Preserve the version history and keep previous rejection reasons visible. On resubmission, return the request to “În așteptare” for the resubmitted dates only. After partial approval, only rejected absences can be resubmitted. Previously approved dates retain their decisions.
- **Why:** Students can correct a submission without starting over or reopening approved absences.
- **Evidence:** Project owner approval of option B on 2026-12-28 for [F-05](../REQUIREMENTS.md). Deadline rules remain open under Q-003.
- **Source:** user · confidence high

## D-065 · Let students edit or cancel pending absence excuse requests
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** While their request is pending, students can edit supporting documents, optional notes and selected absences within the same course under D-058 through D-061. Preserve the edit history. Require explicit confirmation before cancellation. Edits and cancellation apply only to pending items and leave prior decisions intact. Rejected absences follow the resubmission process in D-064.
- **Why:** Students can correct mistakes or withdraw a pending request without disturbing decisions already made.
- **Evidence:** Project owner approval of option C on 2026-12-28 for [F-05](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-066 · Show five absence excuse request statuses
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** On “Motivări”, show a text label with a status color. Use “În așteptare” (yellow) for requests awaiting review, “Aprobată” (green) when all absences are approved, “Aprobată parțial” (orange) when some are approved and the rest rejected, pending after resubmission under D-064 or canceled under D-065, “Respinsă” (red) when all are rejected and “Anulată” (gray) when the student cancels the request.
- **Details:** For partial approval, show the approved count and total, for example “Aprobată parțial — 2 din 3 absențe motivate”. When a date is resubmitted, include the pending count in the summary, for example “Aprobată parțial — 2 din 3 absențe motivate, 1 în curs de verificare”. When the student cancels the remaining pending dates after partial approval, retain the original total and show the canceled count, for example “Aprobată parțial — 2 din 3 absențe motivate, 1 solicitare anulată”. Let students expand the request to see each absence's outcome and any rejection reasons under D-063.
- **Why:** Students can see which dates still need attention.
- **Evidence:** Project owner approval of five statuses, colors and option B for partial resubmission and option A for partial cancellation on 2026-12-28 for [F-05](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-067 · Count excused absences and makeup labs at Rețele locale
- **Status:** approved
- **Date:** 2026-12-29
- **Confirmed:** 2026-12-29
- **Rule:** Allow students to request excuses as often as needed without a semester cap. The lab instructor decides each case under D-062. The instructor verifies the exercise submission in Classroom before approving the excuse. Approval alone confirms submission in the app and records an excused absence without a separate checkbox. Count it toward the attendance requirement and exclude it from the single absence allowance in D-005 and the warning count in D-055.
- **Makeup:** When the student completes the lab with the other subgroup, record presence for the missed meeting once. Both subgroups meet on the same day, which can make this difficult.
- **Why:** Students can satisfy the lab requirement through an accepted excuse with coursework or by attending a makeup lab.
- **Evidence:** Project owner clarification on 2026-12-29. The instructor described one past case in [answer 5](../../INTERVIEW.md#email-questions-and-answers).
- **Source:** user · confidence high

## D-068 · Reserve excuse decisions for the lab instructor at Rețele locale
- **Status:** approved
- **Date:** 2026-12-29
- **Confirmed:** 2026-12-29
- **Rule:** The assigned lab instructor alone manages and decides absence excuse requests at Rețele locale under D-062 and D-067. The secretariat receives a final report. See Q-003 for its content and delivery.
- **Why:** The instructor handles each student's case and the secretariat receives the final results.
- **Evidence:** Project owner clarification on 2026-12-29 for [F-05](../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-069 · Use one semester attendance workbook for both recipients
- **Status:** approved
- **Date:** 2026-12-29
- **Confirmed:** 2026-12-29
- **Rule:** At Rețele locale, use the same final Excel attendance workbook for the course instructor under D-007 and the secretariat under D-068. Adapt the shared workbook to requirements confirmed during the semester.
- **Why:** A single report keeps the results consistent while the instructor clarifies the end-of-semester process.
- **Evidence:** Project owner approval on 2026-12-29. See Q-003 for the official template and delivery process.
- **Source:** user · confidence high

## D-070 · Keep earlier sessions unresolved for students added after closure
- **Status:** approved
- **Date:** 2026-12-29
- **Confirmed:** 2026-12-29
- **Rule:** Show students on all group session rosters. Use the effective date and time they joined the group, including through roster import. Linking an account later or repeating an unchanged import preserves that membership date under D-010 and D-011. If membership began after manual closure or expiry, show “Neînregistrat” and explain that the student joined after the session closed. Only an assigned instructor may resolve this status as present, late or absent with a reason and audit history under D-022 and D-024.
- **Open sessions:** Students who join while attendance is open can check in with a linked account under D-013, as in future sessions. Count those still awaiting check-in under “Neînregistrați”. At closure or expiry, count students already on the roster without a check-in or manual presence as absent. Keep attempts awaiting offline validation under D-023 separate from both counts.
- **Closed sessions:** Keep “Absenți” and add “Neînregistrați” with its own count only while earlier sessions have unresolved late additions on that roster. Preserve the other filters under D-029, D-032 and D-035.
- **Reporting:** Show unresolved earlier entries as “Neînregistrat” in Excel. Temporarily exclude them from absence counts, both sides of the attendance percentage, warnings, eligibility calculations and fraud scoring. Apply the instructor's recorded outcome once resolved. This does not lower the official attendance requirement under D-005 or grant exam eligibility by itself.
- **Why:** Adding a student to a group must not create retroactive absences or award attendance automatically.
- **Evidence:** Owner approval on 2026-12-29 after reviewing a synthetic session closed before a student joined. See [F-01, F-03 through F-07 and H-03](../REQUIREMENTS.md) and [Q-003](OPEN-QUESTIONS.md#q-003--which-attendance-rules-approvals-and-export-format-apply-to-the-real-course).
- **Source:** user · confidence high

## D-071 · Preserve historical attendance when enrollment time is unknown
- **Status:** approved
- **Date:** 2026-12-29
- **Confirmed:** 2026-12-29
- **Rule:** Treat existing group memberships with no recorded start as valid for earlier sessions. Preserve existing outcomes. Record exceptions only where evidence establishes that a student joined after a session closed. Apply D-070 to new memberships.
- **Why:** The original enrollment and import tables did not record membership time. Using migration time would change past attendance.
- **Evidence:** Project owner approved option A after the synthetic demo exposed a retroactive absence. See D-070.
- **Source:** user · confidence high

## D-072 · Open individual course history from the instructor roster
- **Status:** approved
- **Date:** 2026-12-29
- **Confirmed:** 2026-12-29
- **Rule:** Let the assigned instructor open a student's course history on demand from the roster. Use a side panel on desktop and a full-screen panel on phones. Closing returns to the same roster filter. Show attendance totals, late arrivals, absences and pending checks. Show the absence limit only for a confirmed course period. Count a reopened meeting once, include late arrivals as present and exclude unresolved late additions under D-070.
- **Details:** Filter by all meetings, absences, late arrivals or flagged cases. Expand a meeting for attendance times, available observations, review outcomes, instructor notes, corrections and links to the original sessions. Keep dismissed and confirmed cases distinct. History does not affect scores or change student visibility under D-021. Preserve access and retention limits under Q-004.
- **Why:** The instructor needs to consult earlier sessions while reviewing a student's attendance without losing the current roster.
- **Evidence:** Instructor interview answer 10 and project owner approval of option A for #26 on 2026-12-29.
- **Source:** user · confidence high

## D-073 · Count the latest instructor attendance change across reopened sessions
- **Status:** approved
- **Date:** 2026-12-29
- **Confirmed:** 2026-12-29
- **Rule:** Count a meeting once in both histories. Use the most recent explicit attendance correction or confirmed absence across its sessions. Without one, keep the earliest successful check-in. Dismissal and deferral do not change attendance. Preserve the underlying scans, corrections and instructor-only evidence.
- **Why:** A scan in a different session of the same meeting could hide a later manual correction.
- **Evidence:** Project owner selected option B for #26 on 2026-12-29.
- **Source:** user · confidence high

## D-074 · Help instructors find and continue pending reviews
- **Status:** approved
- **Date:** 2026-12-29
- **Confirmed:** 2026-12-29
- **Rule:** Keep an explicit deferral pending even below the automatic review threshold. Show limited or provisional information in individual history and preserve availability at decision time where recorded. Allow name search across roster filters. Sort pending reviews by descending score, preserving roster order for ties. After saving, offer an optional jump to the next matching pending case.
- **Why:** Instructors need to find a student quickly and resume unfinished reviews without losing low-scoring deferrals.
- **Evidence:** Project owner approved the instructor workflow improvements for #26 on 2026-12-29.
- **Source:** user · confidence high

## D-076 · Keep one active excuse request per absence
- **Status:** approved
- **Date:** 2026-12-30
- **Confirmed:** 2026-12-30
- **Rule:** Keep one active request for a student's absence. Direct a duplicate submission to the existing request for pending edits or rejected-date resubmission. A cancelled item no longer reserves that absence. Preserve earlier decisions and document versions under D-064 and D-065.
- **Why:** Multiple requests must not produce competing decisions for the same absence.
- **Evidence:** The owner supplied and reconfirmed the approved delivery plan for issues #43, #44 and #45 on 2026-12-30, including its two proposed edge cases.
- **Source:** user · confidence high

## D-077 · Preserve corrected attendance during pending excuse review
- **Status:** approved
- **Date:** 2026-12-30
- **Confirmed:** 2026-12-30
- **Rule:** If an instructor records presence or makeup attendance while an excuse is pending, retain the request and its history, show that attendance was corrected and prevent a delayed excuse decision from overwriting presence. Serialize decisions with attendance writes and count the meeting once. Existing pending items can still be cancelled by their owner.
- **Why:** A stale review must not undo the instructor's correction or count the meeting twice.
- **Evidence:** The owner supplied and reconfirmed the approved delivery plan for issues #43, #44 and #45 on 2026-12-30, including its two proposed edge cases.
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

## D-078 · Keep semester attendance provisional until completion is confirmed
- **Status:** approved
- **Date:** 2027-01-01
- **Confirmed:** 2027-01-01
- **Rule:** For the course report, count each past or current meeting with a closed or expired attendance session once in its subgroup. List elapsed meetings without a session separately for verification. Exclude future and cancelled meetings. Apply the confirmed course allowance to the selected official period. Keep the final result undetermined when the policy or period is unclear, attendance remains unregistered, or completion has not been confirmed. The calendar end date alone does not confirm completion.
- **Why:** The schedule alone cannot distinguish a cancelled lab from a lab held without the app. A late enrollment must not create an absence or an automatic eligibility decision.
- **Evidence:** The project owner approved the first reporting stage and its provisional calculation on 2027-01-01. See D-005, D-067, D-070, D-073 and Q-003.
- **Source:** user · confidence high

## D-079 · Show current progress and select the confirmed reporting period
- **Status:** approved
- **Date:** 2027-01-01
- **Confirmed:** 2027-01-01
- **Rule:** In instructor reports, select the current confirmed period automatically only when exactly one applies. Otherwise require a period selection. Use the confirmed allowance only for an exact, unambiguous period. During the term, label progress “Prag atins până acum” or “Sub prag momentan”. Use “De verificat” for unresolved cases. Reserve final labels for confirmed completion under D-078. Filter the counters by course, period and subgroup. Export all authorized subgroups regardless of search or table filters.
- **Why:** The instructor can check progress before the semester ends and see which rows need review without declaring a final result.
- **Evidence:** The project owner approved the second reporting stage, including the default period and labels, on 2027-01-01. See Q-003.
- **Source:** user · confidence high

## D-080 · Generate the shared attendance workbook on the server
- **Status:** approved
- **Date:** 2027-01-01
- **Confirmed:** 2027-01-01
- **Rule:** Use ExcelJS to generate one workbook from the assigned instructor's course report snapshot. Include all authorized subgroups for the selected period, independent of filters. Use the same summary and progress labels as the page. Store optional academic year and semester on confirmed terms and show “Neconfirmat” when missing. Use the sheets “Situație semestrială” and “Prezențe pe laborator”. Repeat the subgroup and meeting headers for each print block. Keep personal contact data, internal identifiers, notes, documents and fraud evidence out of the workbook.
- **Why:** The instructor and secretariat need consistent totals and unambiguous meeting dates in the same file.
- **Evidence:** The project owner approved stage three, including ExcelJS, optional metadata and subgroup print headers, on 2027-01-01. See D-069, D-078, D-079 and Q-003.
- **Source:** user · confidence high

## D-081 · Limit offline attendance to current labs
- **Status:** approved
- **Date:** 2027-01-02
- **Confirmed:** 2027-01-02
- **Rule:** Show which of today's scheduled labs are available offline after the instructor loads the meeting and roster online. Allow offline startup even after reopening the app. If connectivity drops during an online session, continue that session with local code rotation and manual attendance. Preserve pending changes across restarts, show synchronization status and refresh the roster on reconnection. Apply D-023 and D-024. Future preparation and other workflows require internet access.
- **Why:** The instructor can finish a lab during an outage and recover unsynchronized work.
- **Evidence:** The project owner confirmed the current lab scope, offline reopening, recovery and conflict testing on 2027-01-02. See F-07 and T-04.
- **Source:** user · confidence high

## D-082 · Resolve contradictory offline attendance with the instructor
- **Status:** approved
- **Date:** 2027-01-02
- **Confirmed:** 2027-01-02
- **Rule:** For two independently started offline sessions for one meeting, apply D-025 in either synchronization order and on retries. Keep a valid check-in when the other session has no entry or only an automatic absence. For two valid scans, use the earliest successful check-in. Require the assigned instructor to resolve an explicit absence against a valid scan, a manual late mark against an on-time scan, or different manual outcomes. Show “În curs de clarificare” until resolution. Keep the result provisional and exclude it from presence and absence totals. Preserve both histories and allow later corrections under D-022 and D-024. Apply D-073 to reopened sessions.
- **Why:** The instructor can assess what happened in class when records disagree.
- **Evidence:** The project owner approved the five cases and provisional treatment on 2027-01-02.
- **Source:** user · confidence high

## D-083 · Prepare a distinct attendance session per instructor device
- **Status:** approved
- **Date:** 2027-01-02
- **Confirmed:** 2027-01-02
- **Rule:** When loading a lab under D-081, prepare a session identifier and rotation key on the server for each instructor device. Start the session on explicit instructor action. Use the prepared identifier for pending scans under D-023. Anchor local rotation to server time at preparation and elapsed device time. Validate pending scans at server receipt time. Keep one active online session per meeting. Reconcile independent offline sessions in a meeting transaction using stable change identifiers across retries and D-082.
- **Why:** Students can submit scans while the instructor is offline, and repeated synchronization preserves each change once.
- **Evidence:** The project owner approved the offline implementation choices on 2027-01-02.
- **Source:** user · confidence high

## D-084 · Require reconnection after a backwards clock change
- **Status:** approved
- **Date:** 2027-01-02
- **Confirmed:** 2027-01-02
- **Rule:** Use elapsed monotonic time during local projection. On recovery, if the device time precedes the saved clock reference, withhold the code and ask the instructor to reconnect.
- **Why:** The local device cannot verify the current window after a backwards clock change while the application was closed.
- **Evidence:** The project owner approved the stage two plan and the reconnection rule on 2027-01-02. See D-083.
- **Source:** user · confidence high

## D-085 · Open student check-in directly from the timetable
- **Status:** approved
- **Date:** 2027-01-02
- **Confirmed:** 2027-01-02
- **Rule:** Show “Scanează QR” at the top of the signed-in student's timetable for both online and offline instructor sessions. Open the same scanner and manual code form without requiring course selection. Reject unrelated QR content with an explanation and allow another scan. Verify enrollment on the server. Match manual codes only against eligible active sessions and today's prepared labs. If several sessions match, ask for the QR. Apply D-013 and D-023 to the result. Keep unsynchronized instructor changes on the original device until server confirmation and recover them after reauthentication only for the verified instructor who made them.
- **Why:** Students can check in before the instructor's offline session appears in the active list. Reauthentication must preserve pending work without exposing it to another account.
- **Evidence:** The project owner approved direct scanning, ambiguous code handling and recovery across sign-ins on 2027-01-02.
- **Source:** user · confidence high

## D-086 · Separate student scanning from the timetable
- **Status:** approved
- **Date:** 2027-01-02
- **Confirmed:** 2027-01-02
- **Rule:** Use Midnight Indigo tokens, Geist, Lucide, reusable controls and responsive role-specific navigation. Keep the dark sign-in screen, navy instructor sidebar, light workspace, student bottom navigation and dedicated projection without global navigation. Keep the student attendance overview, warnings based on confirmed rules, upcoming enrolled meetings, detailed course history and active session links in the timetable.
- **Navigation:** Both “Scanare” in the bottom bar and “Scanează QR” in the timetable open /scaneaza directly under D-085. Provide a visible exit to /orar#sesiuni-active that stops the camera and creates no attendance. On accepted submission, return automatically to that section and highlight the matching session with its confirmed, duplicate or pending result. Include pending offline attempts even before the session appears online. Keep errors on the scanner with retry and exit available.
- **Why:** Students can scan without selecting a course and see the outcome alongside their sessions.
- **Evidence:** The project owner approved the stage three navigation and replacement of D-014 and D-054 on 2027-01-02.
- **Source:** user · confidence high

## D-087 · Wait for closure of a second open offline session
- **Status:** approved
- **Date:** 2027-01-02
- **Confirmed:** 2027-01-02
- **Rule:** When another session for the meeting is active online, keep the second open offline session on its device and its scans pending on the server. Retry synchronization on local closure or expiry. Preserve each session's actual interval and reconcile under D-082.
- **Why:** D-013 and D-083 permit one active online session per meeting.
- **Evidence:** Project owner approved the stage four plan and both clarifications on 2027-01-02.
- **Source:** user · confidence high

## D-088 · Keep manual presence against a late scan
- **Status:** approved
- **Date:** 2027-01-02
- **Confirmed:** 2027-01-02
- **Rule:** When one independent offline session records manual presence and another records a late scan, use the manual presence under D-073. Retain the scan time in history. Apply D-082 to the reverse case of a manual late mark and an on-time scan.
- **Why:** An explicit instructor correction takes priority over an uncorrected late scan.
- **Evidence:** Project owner approved the stage four plan and both clarifications on 2027-01-02.
- **Source:** user · confidence high
