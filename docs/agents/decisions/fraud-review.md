# Fraud review

## D-015 · Explain advisory scores in expandable instructor roster rows
- **Status:** approved
- **Date:** 2026-12-23
- **Confirmed:** 2026-12-24
- **Rule:** Use the score to prioritize instructor review. Give less weight to observations with plausible everyday explanations. Avoid counting correlated evidence twice. Missing optional inputs and refused permissions contribute zero. A signal or score never changes attendance automatically. Only an explicit instructor decision can change attendance following a review.
- **Instructor view:** Keep every row collapsed by default in the [instructor roster](../../../app/prezenta/[id]/panel.tsx). Show the student's name, check-in time, attendance status and review score. Let the instructor expand and collapse each row independently. Show all authorized details for that student, including the attempt timeline, observations, points counted or excluded and why, possible legitimate explanations, limitations and available review history. Distinguish observed facts from interpretations. Viewing details leaves attendance unchanged.
- **Why:** The instructor can scan the whole group and investigate individual cases. Two students may legitimately share a phone when one battery dies.
- **Evidence:** Project owner approval and roster suggestion on 2026-12-23, [instructor interview, answer 10](../../../INTERVIEW.md#email-questions-and-answers) and [F-04 and X-02](../../REQUIREMENTS.md). See [#25](https://github.com/AlexBarac7/CourseAttendance/issues/25) for scoring, [#26](https://github.com/AlexBarac7/CourseAttendance/issues/26) for the instructor view and [Q-004](../OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect) for unresolved pilot permissions.
- **Source:** user · confidence high

## D-016 · Limit browser pseudonyms to one attendance session
- **Status:** approved
- **Date:** 2026-12-26
- **Confirmed:** 2026-12-26
- **Rule:** Use a temporary random browser cookie specific to one attendance session and independent of the signed-in account. Derive a session-specific pseudonym on the server and store it only on accepted attempts in the private journal. Missing or invalid input carries no penalty. Limit this work to synthetic data while Q-004 remains unresolved.
- **Why:** The instructor may need to review multiple accounts using one browser during a meeting. Linking browser profiles across meetings or identifying hardware is unnecessary. A borrowed phone can explain a match.
- **Evidence:** Project owner approval of [issue #21](https://github.com/AlexBarac7/CourseAttendance/issues/21) and D-016 on 2026-12-26. See [T-02 and X-04](../../REQUIREMENTS.md) and [Q-004](../OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect).
- **Source:** user · confidence high

## D-017 · Explain shared browser profiles and rapid check-ins separately
- **Status:** approved
- **Date:** 2026-12-26
- **Confirmed:** 2026-12-26
- **Rule:** For synthetic evaluation, compare the first accepted check-in per account within each attendance session. A usable browser pseudonym shared by distinct accounts produces one shared-profile observation for each account involved. Also produce one rapid check-in observation per account if its closest other account on that profile checked in within 1000 ms, including simultaneous arrivals and exactly 1000 ms. Use server times. Missing data carries no penalty. Keep observations advisory under D-015 and preserve the limits of D-016.
- **Why:** A group can contain more than two accounts. Each person needs a consistent explanation regardless of query order, without counting retries or multiplying observations for every pair.
- **Evidence:** Project owner approval of the [issue #22](https://github.com/AlexBarac7/CourseAttendance/issues/22) plan and D-017 on 2026-12-26. See [F-04 and X-01](../../REQUIREMENTS.md) and [Q-004](../OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect).
- **Source:** user · confidence high

## D-018 · Pseudonymize network prefixes and IP countries for synthetic check-ins
- **Status:** approved
- **Date:** 2026-12-26
- **Confirmed:** 2026-12-26
- **Rule:** In synthetic tests use optional IPv4 /24 or IPv6 /64 network prefixes and assigned ISO 3166-1 alpha-2 IP country codes. Derive separate session-specific HMAC-SHA256 pseudonyms on the server. Store them only on accepted attempts. Keep raw addresses, prefixes and country codes out of application logs and persistent records. Missing or unverified inputs carry no penalty. Keep real collection disabled pending Q-004 and source verification in each deployment environment.
- **Why:** Later comparisons within a session and code generation need equality checks. Different networks can serve adjacent students, and IP location can reflect an exit point far from a device. Neither input can establish physical presence.
- **Evidence:** Project owner approval of [issue #23](https://github.com/AlexBarac7/CourseAttendance/issues/23) stage A on 2026-12-26. See [F-04 and T-02](../../REQUIREMENTS.md) and [network evidence](../../FRAUD-DETECTION.md#network-evidence).
- **Source:** user · confidence high

## D-019 · Report network divergence once per code generation
- **Status:** approved
- **Date:** 2026-12-26
- **Confirmed:** 2026-12-26
- **Rule:** In synthetic evaluation, emit a single contextual observation per attendance session and matched code generation when two distinct accounts have accepted check-ins with complete, valid pseudonyms and both their network prefixes and IP countries differ. Exclude incomplete rows without penalty. Never attribute suspicion to an individual or change attendance automatically.
- **Why:** A shared code generation can involve many accounts. A different exit country can reflect a VPN or roaming. Counting pairs or singling out a minority connection could mislead the instructor.
- **Evidence:** Project owner approval of [issue #23](https://github.com/AlexBarac7/CourseAttendance/issues/23) stage B on 2026-12-26. See [network divergence](../../FRAUD-DETECTION.md#network-divergence), D-015, D-018 and [Q-004](../OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect).
- **Source:** user · confidence high

## D-020 · Ask for optional location per session and retain only the classification
- **Status:** approved
- **Date:** 2026-12-26
- **Confirmed:** 2026-12-26
- **Rule:** Explain the purpose and let the student opt in separately for each attendance session, even when the browser remembers permission. Use coordinates and reported accuracy transiently. Retain only `inside`, `outside`, `uncertain` or `unavailable`. If accuracy is insufficient or the uncertainty area touches the boundary, classify as uncertain. Refusal and technical failure look identical to the instructor. Neither unavailable nor uncertain readings contribute points. Check-in remains available in every case.
- **Pilot scope:** Prefer the lab building with a surrounding margin, subject to instructor confirmation. Confirm the building, margin, campus boundary and accuracy criteria under Q-004. Being outside the building zone alone cannot establish that someone is off campus. A classification alone cannot measure distance between devices.
- **Why:** A student controls each use of location. Imprecise readings near a boundary can place someone on either side.
- **Evidence:** Project owner approval of section 1 on 2026-12-26 for [issue #24](https://github.com/AlexBarac7/CourseAttendance/issues/24). Real collection remains pending Q-004.
- **Source:** user · confidence high

## D-021 · Restrict fraud review to assigned instructors and explain decisions to students
- **Status:** approved
- **Date:** 2026-12-26
- **Confirmed:** 2026-12-26
- **Rule:** Only an instructor assigned to the course can review suspicions. Show the evidence and student history described in D-015 and allow an internal note. For an individual case, confirming suspicion records an absence, clearing it preserves presence, and deferring keeps the case pending with attendance unchanged. Require a reason for confirmation and dismissal. A deferral note is optional. The contextual network observation in D-019 contributes zero individual points.
- **Student view:** Show students their own attendance status, check-in time, corrections and official reasons for changes. Keep scores, technical observations, internal notes and other students' data out of this view. Confirm pilot access with the institution under Q-004.
- **Why:** Instructors need to explain decisions and identify false positives. A network observation describes a group and cannot identify who shared a code.
- **Evidence:** Project owner approval of section 2 on 2026-12-26 and the [review proposal](../../../INTERVIEW.md#instructor-review-of-fraud-signals).
- **Source:** user · confidence high

## D-022 · Require a reason and preserve history for manual attendance corrections
- **Status:** approved
- **Date:** 2026-12-26
- **Confirmed:** 2026-12-26
- **Rule:** An assigned instructor can open a student's history from the session roster and change attendance in either direction between absent, present and present with a late marker. Allow corrections after session closure throughout the semester, subject to course rules. Require a reason and retain the student, course, meeting, previous and new status, instructor, date, time and reason for every change.
- **Why:** The instructor can correct an omission after class while preserving the original outcome and a traceable explanation.
- **Evidence:** Project owner approval of section 3 on 2026-12-26 and the [manual correction proposal](../../../INTERVIEW.md#session-roster-and-manual-corrections). Course-specific rules remain under Q-003.
- **Source:** user · confidence high
