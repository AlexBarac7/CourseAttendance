# Open questions — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> Unknowns. Work that depends on an open question is out of scope until it is
> answered. Only the user answers; an agent never answers by guessing. An agent may
> write a `Proposed answer` the evidence supports; the question stays
> `investigating` until the user confirms it.
> Answered entries stay, with the answer and date, and usually become a D- or PATTERN-.
<!-- graffino-agentic:end -->

## Index
- Q-001 · Which course, instructor and three meetings will be used for the pilot?
- Q-002 · Which stack and production hosting will the project use? · _answered_
- Q-003 · Which attendance rules, approvals and export format apply to the real course? · _investigating_
- Q-004 · Which fraud signals and data can the pilot collect?
- Q-005 · What should student check-in do while the instructor is offline?
- Q-006 · Which university identity provider can the pilot use?
- Q-007 · What Excel roster layout will the pilot import? · _answered_

---

## Q-001 · Which course, instructor and three meetings will be used for the pilot?
- **Status:** open
- **Blocks:** The three pilot meeting dates and expected number of distinct students.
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
- **Blocks:** Late classification, excused absences, exam eligibility and report acceptance.
- **Who answers:** Instructor for lab practice. Course coordinator or secretariat for official reporting.
- **Confirmed policy:** [D-004 through D-006](DECISIONS.md#d-004--count-late-arrivals-as-present-at-rețele-locale) record late attendance, the one-absence allowance and early departures at Rețele locale.
- **Context:** The instructor described accepting a justified absence once and asking the student to submit a lab exercise through Classroom. She offered feedback and answered questions. When feasible, she prefers a makeup lab with her other subgroup. Both subgroups meet on the same day. See [email answer 5](../../INTERVIEW.md#email-questions-and-answers).
- **Remaining policy questions:** Confirm how an accepted excuse with a submitted exercise or a completed makeup lab is recorded and how it affects the one-absence allowance. Confirm how a check-in at exactly ten minutes is classified, when check-in closes, how the instructor tracks time attended and recurring early departures, and who can approve excuses in the application.
- **Reporting context:** In [email answer 8](../../INTERVIEW.md#email-questions-and-answers), the lab instructor was unsure whether the attendance record had to be submitted at the end of the semester.
- **Reporting evidence:** In an email follow-up shared by the project owner on 10 December 2026, the lab instructor relayed a discussion with the course coordinator. Attendance records are used to verify compliance with the attendance rules and whether students meet the minimum attendance required to sit the exam. The lab instructor manages the grade and attendance records and makes decisions about attendance. The attendance record may be checked at the exam in borderline cases.
- **Confirmed reporting workflow:** The lab instructor exports the semester attendance report in Excel and gives it to the course instructor. See [D-007](DECISIONS.md#d-007--import-the-roster-and-export-the-attendance-report-in-excel-at-rețele-locale).
- **Remaining reporting questions:** Confirm the workbook layout and whether a template is required. Obtain the instructor's acceptance of a sample Excel export under DOD-04.

## Q-004 · Which fraud signals and data can the pilot collect?
- **Status:** open
- **Blocks:** Rotation settings, threshold validation, device fingerprinting, optional geolocation and the false-positive measurement plan.
- **Who answers:** Project owner and instructor, informed by student interviews
- **Context:** The instructor requested attempt times, repeated attempts, review notes and student history. Confirm which attempt data may be retained and who can see flags, notes and outcomes, including what the student may see. See [email answer 10 and the instructor's suggestions](../../INTERVIEW.md#email-questions-and-answers).

## Q-005 · What should student check-in do while the instructor is offline?
- **Status:** open
- **Blocks:** Offline session start, synchronization and conflict handling.
- **Who answers:** Project owner and instructor
- **Context:** The [instructor asked what happens if the network drops during scanning](../../INTERVIEW.md#other-suggestions-from-the-instructor). Confirm what students can do when the instructor is offline and when their own phones are also offline, and what feedback they see before synchronization.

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
