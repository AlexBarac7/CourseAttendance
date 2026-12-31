# Absence excuses and attendance totals

Use the local Supabase CLI stack with migrations applied, a production build
and Playwright Chromium. The Compose quickstart lacks Storage. Use synthetic
accounts and documents only. Run `npm test` and
`node scripts/test-local.mjs tests/excuses.spec.ts`.

## Synthetic walkthrough

1. Enroll a student before opening three meetings in one course. Close the
   sessions without a check-in. From Orar, open the course history and choose
   “Solicită motivarea”. Check the course and date. Opening “Motivări” directly
   also lets the student choose a course and dates.
2. Select all three absences and attach a synthetic PDF. Leave notes blank.
   Submit and check “În așteptare”. A second student or unrelated instructor
   cannot open the attachment. Trying the same absence again links to the
   existing request.
3. As the assigned instructor, check the exercises in Classroom. Approve two
   dates and reject one with “Alt motiv” and a synthetic explanation.
   Approval itself records the verification. Classroom is checked manually.
4. As the student, check “Aprobată parțial”, replace the document and resubmit
   the rejected date. Inspect the old document and reason in the history.
   Confirm cancellation of the pending date. Two of three dates remain approved.
5. For a makeup lab, use the existing instructor correction on the missed
   meeting, mark present and record the reason. A pending request stays visible
   and a stale decision cannot override presence. Compare both histories.

## Verification and limits

[Document and status tests](../tests/excuses.test.ts) cover upload metadata,
rejection reasons and five labels. [Summary tests](../tests/attendance-summary.test.ts)
cover warning boundaries, late attendance and exclusions. The
[integration suite](../tests/excuses.spec.ts) includes “concurrent decisions
and student edits commit only one version”, “private documents and decisions
reject other students and an unrelated instructor” and “student can open
the mobile excuse form from an absence and submit a synthetic document”.

An upload reservation and its private object can exist before submission.
The server verifies ownership, size and file signature before attaching them.
A failed submission creates no partial request. Retrying the same creation
returns the existing request. A stale change returns HTTP 409. Download
links expire after 60 seconds. Abandoned uploads and earlier versions have
no automatic deletion schedule pending confirmation under Q-003.

Only a single confirmed active period in private.attendance_terms supplies
the dashboard limit. With one permitted absence, zero is green, one reaches
the limit and two exceed it. The percentage counts present, late and excused
meetings over those meetings plus unexcused absences. Open and unresolved
entries are excluded. Without a confirmed period the overview labels the
all-time totals and omits the warning. No final exam decision is inferred.

On 2026-12-31 all 149 unit tests, 13 local excuse tests and seven selected
attendance history and timetable regressions passed across targeted runs.
The Chromium test used a 375 px viewport and a synthetic PDF. It passed
after locating the course selector by its exact accessible name and role.
Physical camera capture, real documents and pilot eligibility were not tested.

The owner also tested the local synthetic course on 2026-12-31. After
partial approval, the student revised the rejected date twice. The owner
confirmed that the absence count updated and the instructor could open the
document. A read-only check found five approved dates across two requests,
three and seven saved versions respectively, and no missing or mismatched
Storage objects across the ten document references. This was a local check,
not pilot evidence.
