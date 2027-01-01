# Open questions — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> Unknowns. Work that depends on an open question is out of scope until it is
> answered. Only the user answers; an agent never answers by guessing. An agent may
> write a `Proposed answer` the evidence supports; the question stays
> `investigating` until the user confirms it.
> Answered entries stay, with the answer and date, and usually become a D- or PATTERN-.
<!-- graffino-agentic:end -->

## Index
- Q-001 · Which course, instructor and three meetings will be used for the pilot? · _investigating_
- Q-002 · Which stack and production hosting will the project use? · _answered_
- Q-003 · Which attendance rules, approvals and export format apply to the real course? · _investigating_
- Q-004 · Which fraud signals and data can the pilot collect? · _investigating_
- Q-005 · What should student check-in do while the instructor is offline? · _answered_
- Q-006 · Which university identity provider can the pilot use?
- Q-007 · What Excel roster layout will the pilot import? · _answered_
- Q-008 · How should the instructor roster handle unresolved review states? · _answered_

---

## Q-001 · Which course, instructor and three meetings will be used for the pilot?
- **Status:** investigating
- **Blocks:** Confirm the three actual subgroup meetings and expected distinct participant count.
- **Proposed answer:** [Instructor email](../../INTERVIEW.md#instructor-follow-up-on-30-december-2026) confirms availability on 12 and 19 January 2027. Confirm which subgroup meetings will run and whether 19 January will have a real lab. A volunteer test alone cannot establish a real class meeting.
- **Who answers:** Project owner and instructor
- **Context:** The [Rețele locale instructor agreed to a trial](../../INTERVIEW.md#instructor-interview--rețele-locale). The in-person discussion in IE006 introduced the application.
- **Confirmed subgroups:** The project owner selected third-year ISM subgroups 31/1 and 31/2 for the pilot on 10 December 2026.

## Q-002 · Which stack and production hosting will the project use?
- **Status:** answered
- **Answered:** 2026-12-07 by the project owner.
- **Answer:** One Next.js application with React, TypeScript, and a Node.js API on Vercel. Managed Supabase provides PostgreSQL, Auth, and private Storage. Docker Engine and the Supabase CLI support development, with Docker and real PostgreSQL in GitHub Actions. See D-001, D-002, and D-003 in [Decisions](DECISIONS.md).
- **Follow-up:** The university sign-in part of the original question moved to Q-006.

## Q-003 · Which attendance rules, approvals and export format apply to the real course?
- **Status:** investigating
- **Blocks:** Document retention for real use, unresolved exam eligibility and report acceptance.
- **Document lifecycle:** Confirm any submission deadline, retention and deletion rules for abandoned uploads, submitted versions and backups before using real documents. Synthetic development follows D-057 through D-068, D-076 and D-077. No deadline or automatic deletion period has been inferred.
- **Who answers:** Instructor for lab practice. Course coordinator or secretariat for official reporting.
- **Confirmed policy:** [D-004 through D-006](DECISIONS.md#d-004--count-late-arrivals-as-present-at-rețele-locale) record late attendance, the one-absence allowance and early departures at Rețele locale.
- **Context:** The instructor described accepting a justified absence once and asking the student to submit a lab exercise through Classroom. She offered feedback and answered questions. When feasible, she prefers a makeup lab with her other subgroup. Both subgroups meet on the same day. See [email answer 5](../../INTERVIEW.md#email-questions-and-answers).
- **Owner input (2026-12-26):** [D-022](decisions/fraud-review.md#d-022--require-a-reason-and-preserve-history-for-manual-attendance-corrections) covers manual corrections and their history. Confirm any course-specific restrictions on corrections through semester end.
- **Student dashboard:** [D-054](DECISIONS.md#d-054--show-an-attendance-dashboard-on-the-student-home-page) defines the overview. [D-055](DECISIONS.md#d-055--show-attendance-warnings-against-each-course-absence-limit) defines the four states and the approved warning threshold.
- **Multi-date review:** [D-062](DECISIONS.md#d-062--review-an-excuse-request-as-a-whole-or-by-absence) covers whole-request and individual decisions for D-061.
- **Mixed request status:** Under [D-066](DECISIONS.md#d-066--show-five-absence-excuse-request-statuses), the owner confirmed partial approval for both pending resubmissions and cancellation of the remaining dates after partial approval.
- **Submission deadline:** Which deadlines, if any, apply to initial requests and [resubmissions under D-064](DECISIONS.md#d-064--revise-and-resubmit-rejected-absence-excuses)? [D-063](DECISIONS.md#d-063--explain-rejected-absence-excuses-to-students) makes the corresponding rejection reason conditional on that rule.
- **Owner input (2026-12-29):** [D-067](DECISIONS.md#d-067--count-excused-absences-and-makeup-labs-at-rețele-locale) covers repeated requests, instructor decisions and the attendance calculation. The instructor described one past acceptance.
- **Review and reporting:** [D-068](DECISIONS.md#d-068--reserve-excuse-decisions-for-the-lab-instructor-at-rețele-locale) assigns excuse decisions to the lab instructor alone. [D-069](DECISIONS.md#d-069--use-one-semester-attendance-workbook-for-both-recipients) specifies one shared workbook. Confirm the official delivery process at semester end.
- **Late enrollment:** D-070 governs provisional calculations. Confirm with the instructor how to finalize exam eligibility if earlier sessions remain unresolved at semester end. D-005 still sets the course requirement.
- **Remaining policy questions:** See D-013 for the confirmed late boundary and closing rule. Confirm how the instructor tracks time attended and recurring early departures.
- **Reporting context:** In [email answer 8](../../INTERVIEW.md#email-questions-and-answers), the lab instructor was unsure whether the attendance record had to be submitted at the end of the semester.
- **Reporting evidence:** In an email follow-up shared by the project owner on 10 December 2026, the lab instructor relayed a discussion with the course coordinator. Attendance records are used to verify compliance with the attendance rules and whether students meet the minimum attendance required to sit the exam. The lab instructor manages the grade and attendance records and makes decisions about attendance. The attendance record may be checked at the exam in borderline cases.
- **Confirmed reporting workflow:** The lab instructor exports the semester attendance report in Excel and gives it to the course instructor. See [D-007](DECISIONS.md#d-007--import-the-roster-and-export-the-attendance-report-in-excel-at-rețele-locale).
- **Remaining reporting questions:** Confirm the workbook layout and whether a template is required. Obtain the instructor's acceptance of the [sample Excel report](../examples/attendance-report-demo.xlsx) under DOD-04. Confirm the official term dates and labels, the required fields and signatures, the recipients and deadline, and how to record labs held without an attendance session. Ask separately about a student who reaches the minimum with unresolved meetings.

## Q-004 · Which fraud signals and data can the pilot collect?
- **Status:** investigating
- **Proposed answer:** [Instructor email](../../INTERVIEW.md#instructor-follow-up-on-30-december-2026) supports the four checks and relative ranking in D-037 through D-040. Confirm the exact code age and timing rules. For D-046, check every alert in person and sample students without alerts. Confirm sampling and eligibility per signal before estimating rates.
- **Pilot conditions:** Obtain individual student consent for the trial. Confirm the notice, permitted fields and access for the instructor, individual students and project owner. Clarify whether the proposed deletion within 30 days after semester end covers technical evidence, decisions and backups separately from the proposed session based deadline.
- **Blocks:** Threshold validation, device fingerprinting, optional geolocation and signal-specific eligibility for false positive measurement.
- **Who answers:** Project owner and instructor, informed by student interviews
- **Context:** The instructor requested attempt times, repeated attempts, review notes and student history. Rotation is settled in D-013. Confirm which attempt data may be retained and who can see flags, notes and outcomes, including what the student may see. See [email answer 10 and the instructor's suggestions](../../INTERVIEW.md#email-questions-and-answers).
- **Owner input (2026-12-23):** [D-015](decisions/fraud-review.md#d-015--explain-advisory-scores-in-expandable-instructor-roster-rows) records the approved scoring principles and expandable roster. The owner wants instructors to be able to record false positives. Numerical weights and priority bands remain experimental pending [issue #25](https://github.com/AlexBarac7/CourseAttendance/issues/25) and pilot measurements.
- **Example for review:** If authorized, the expanded row could show that two accounts used the same browser profile 75 seconds apart. A student may have borrowed a phone after their battery died. The observation alone cannot identify who held the phone. Keep raw identifiers out of the explanation.
- **Owner preferences (2026-12-23):** Use session-specific browser and network prefix pseudonyms and optional location classification. Automatically delete technical evidence 30 days after session closure. Keep review decisions and necessary reasons until semester end, academic attendance under university policy and anonymous statistics for project evaluation. See [retention and limitations](../FRAUD-DETECTION.md#retention-and-deletion).
- **Review sequence (2026-12-23):** The owner confirmed the design stage of #18 is complete for synthetic development. Build the [attempt journal](https://github.com/AlexBarac7/CourseAttendance/issues/19) first, then demonstrate the working review flow using [synthetic cases](../FRAUD-DETECTION.md#instructor-walkthrough). Keep #18 open for instructor feedback and pilot permissions.
- **Owner input (2026-12-26):** [D-020](decisions/fraud-review.md#d-020--ask-for-optional-location-per-session-and-retain-only-the-classification) and [D-021](decisions/fraud-review.md#d-021--restrict-fraud-review-to-assigned-instructors-and-explain-decisions-to-students) originally covered optional location, review outcomes, visibility and zero individual points for network divergence. Confirm the building zone, margin, campus boundary, accuracy criteria and a defensible comparison for divergent locations before pilot use. No real data collection is authorized by these choices.
- **Owner input (2026-12-28):** [D-026](decisions/fraud-review.md#d-026--keep-scoring-settings-fixed-for-instructors-and-explain-priority) assigns weights and thresholds to the project team. Instructors see the breakdown and applicable priority range. Numerical values remain provisional.
- **Owner input (2026-12-28):** [D-036](decisions/fraud-review.md#d-036--cap-review-scores-and-assign-four-priority-bands) sets the initial score cap and priority bands and confirms the existing colors. Pilot calibration remains pending.
- **Owner input (2026-12-28):** [D-037](decisions/fraud-review.md#d-037--assign-40-points-for-a-shared-browser-profile) sets the shared-profile weight. [D-038](decisions/fraud-review.md#d-038--add-20-points-for-rapid-check-ins-on-a-shared-browser-profile) defines the additional timing contribution.
- **Owner input (2026-12-28):** [D-039](decisions/fraud-review.md#d-039--assign-10-points-once-per-session-for-a-stale-code) sets the stale-code contribution and its per-student, per-session limit.
- **Owner input (2026-12-28):** [D-040](decisions/fraud-review.md#d-040--assign-15-points-for-repeated-invalid-code-attempts) defines repeated failures. [D-047](decisions/fraud-review.md#d-047--identify-each-student-submission-across-automatic-retries) distinguishes automatic retries from new student submissions for scoring.
- **Owner input (2026-12-28):** [D-041](decisions/fraud-review.md#d-041--assign-50-points-for-an-outside-campus-classification) originally set the outside-campus weight. [D-042](decisions/fraud-review.md#d-042--report-geographic-divergence-as-session-context-only) settles how to report and score geographic divergence.
- **Review after new evidence:** [D-048](decisions/fraud-review.md#d-048--update-review-scores-live-and-recompute-at-session-close) defines score updates. [D-049](decisions/fraud-review.md#d-049--reopen-dismissed-reviews-only-for-new-individual-signals) covers reopening after dismissal. The project owner confirmed on 2026-12-28 that D-032 still applies without exception.
- **Scoring and detection:** D-027 through D-030 govern presentation only. The initial weights and [aggregation rule](decisions/fraud-review.md#d-043--sum-eligible-contributions-and-explain-score-capping) are settled. Confirm a defensible geographic comparison before enabling it. See Q-008 for display questions.
- **Owner input (2026-12-28):** [D-044](decisions/fraud-review.md#d-044--confirm-false-positives-per-signal-when-dismissing-a-suspicion) defines how instructors label individual false positives.
- **Owner input (2026-12-28):** [D-045](decisions/fraud-review.md#d-045--show-pilot-false-positive-rates-in-optional-signal-details) specifies where measured rates appear.
- **Owner input (2026-12-28):** [D-046](decisions/fraud-review.md#d-046--calculate-false-positive-rates-per-signal) settles the formula, exclusions and reporting rules. The unit of analysis for each signal still needs instructor confirmation.
- **Owner input (2026-12-28):** [D-050](decisions/fraud-review.md#d-050--score-uncertain-lab-distance-separately-from-outside-campus) replaces D-020 and D-041. [D-051](decisions/fraud-review.md#d-051--center-the-lab-radius-on-the-scheduled-building) defines the reference point. Confirm the pilot building, its coordinates, coverage, campus boundary and pilot permissions. The owner confirmed the on-campus case beyond the lab radius under D-050. Confirm eligibility for measuring false positives on uncertain lab distances separately.
- **Temporary venues:** [D-052](decisions/fraud-review.md#d-052--let-instructors-propose-buildings-for-administrator-approval) covers building proposals and approved moves. [D-053](decisions/fraud-review.md#d-053--skip-location-checks-for-a-meeting-moved-to-an-unapproved-building) covers attendance during a move before approval and subsequent permanent location updates.
- **Owner input (2026-12-30):** Keep the [synthetic location workflow](../FRAUD-DETECTION.md#local-location-walkthrough) integrated through [PR #42](https://github.com/AlexBarac7/CourseAttendance/pull/42). Defer real device location collection, building administration and geographic validation of the campus until the necessary institutional approvals and verified site information are available. D-050 through D-053 and [D-075](decisions/fraud-review.md#d-075--score-uncertain-campus-membership-beyond-the-lab-radius) still apply. [Issue #24](https://github.com/AlexBarac7/CourseAttendance/issues/24) remains open. This choice grants no permission to collect student locations. Geographic divergence remains disabled under D-042. Pilot eligibility and false positive measurements remain unresolved.
- **Still to confirm for [issue #18](https://github.com/AlexBarac7/CourseAttendance/issues/18):** Review permitted inputs, access, consent, deletion and backup handling with the instructor and university. Confirm the [eligible legitimate cases](../FRAUD-DETECTION.md#proposed-false-positive-measurement) with the instructor. Prefix differences and campus classifications alone cannot establish distance. Define defensible comparisons before enabling those signals. Owner preferences alone do not authorize pilot data collection.

## Q-005 · What should student check-in do while the instructor is offline?
- **Status:** answered
- **Answered:** 2026-12-28 by the project owner.
- **Answer:** Follow D-023 and D-024 for check-in during outages. Apply [D-025](DECISIONS.md#d-025--merge-offline-sessions-and-review-conflicting-attendance) when two offline sessions synchronize for one meeting.
- **Owner input (2026-12-28):** [D-023](DECISIONS.md#d-023--defer-validation-when-only-the-instructor-is-offline) covers online students, deferred validation and manual fallback if synchronization becomes impossible.
- **Owner input (2026-12-28):** [D-024](decisions/fraud-review.md#d-024--select-a-reason-for-manual-attendance-changes) covers manual attendance for offline students, reason selection and notes.
- **Context:** The [instructor asked what happens if the network drops during scanning](../../INTERVIEW.md#other-suggestions-from-the-instructor).

## Q-006 · Which university identity provider can the pilot use?
- **Status:** open
- **Blocks:** Configuring and verifying university sign-in for the pilot.
- **Who answers:** Project owner and university contact.
- **Context:** Supabase Auth is approved in D-002. The university provider, integration permissions, and approval remain to be confirmed.

## Q-007 · What Excel roster layout will the pilot import?
- **Status:** answered
- **Answered:** 2026-12-10 by the project owner, who confirmed that the inspected workbook matches the third-year roster layout.
- **Answer:** The third-year ISM roster for the pilot has one worksheet. Its columns, from A to E, are row number, matriculation number, full name, numeric subgroup, and university email. In the ISM group 31 workbook, subgroup values `1` and `2` identify 31/1 and 31/2. The full-name column includes the father's initials where shown. Student email addresses use `@ulbsibiu.ro`. See the import workflow in [D-007](DECISIONS.md#d-007--import-the-roster-and-export-the-attendance-report-in-excel-at-rețele-locale) and the [instructor's email answer 2](../../INTERVIEW.md#email-questions-and-answers).
- **Context:** The inspected workbook uses fictitious student data. The project owner reported that first- and second-year rosters use other layouts, including a different matriculation-number column position.

## Q-008 · How should the instructor roster handle unresolved review states?
- **Status:** answered
- **Answered:** 2026-12-28 by the project owner.
- **Answer:** Apply D-070 and D-032 through D-034 for attendance, review membership, availability and activation. Follow [D-035](decisions/fraud-review.md#d-035--hide-review-controls-when-no-checks-are-authorized) when the university authorizes no checks.
- **Context:** [D-029](decisions/fraud-review.md#d-029--filter-the-instructor-roster-by-attendance-and-review-status) and [D-030](decisions/fraud-review.md#d-030--present-review-priorities-and-data-availability-with-accessible-semantic-labels) establish the presentation. Q-004 covers scoring, detection and pilot permissions.
- **Owner input (2026-12-29):** [D-070](DECISIONS.md#d-070--keep-earlier-sessions-unresolved-for-students-added-after-closure) replaces D-031 and keeps unresolved late additions separate from absences after closure.
- **Owner input (2026-12-28):** [D-032](decisions/fraud-review.md#d-032--filter-unresolved-reviews-by-priority-and-instructor-outcome) resolves review filter membership, instructor outcomes and preservation of the original score and review history.
- **Owner input (2026-12-28):** [D-033](decisions/fraud-review.md#d-033--classify-review-availability-by-essential-checks) defines complete, limited and inactive checks.
- **Owner input (2026-12-28):** [D-034](decisions/fraud-review.md#d-034--start-authorized-review-checks-automatically-for-every-session) settles automatic activation and instructor controls.
