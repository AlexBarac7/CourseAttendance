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

## D-024 · Select a reason for manual attendance changes
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** For each manual attendance change under D-022, require the instructor to select a reason: student without internet access, technical problems, student without a phone, or other. Keep the notes field visible. Notes are optional for the first three choices. Require an explanation for other. Preserve the selected reason and any notes in the change history.
- **Offline:** When the student has no internet access, the instructor records attendance manually. If the instructor is also offline, save the change locally and synchronize it later.
- **Why:** Instructors can document common cases without typing while keeping a reason for every change.
- **Evidence:** Project owner approval of manual attendance for offline students and option A for the reason field on 2026-12-28. See [F-06 and F-07](../../REQUIREMENTS.md).
- **Source:** user · confidence high

## D-026 · Keep scoring settings fixed for instructors and explain priority
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** The project team sets signal weights and review priority thresholds. Instructors cannot adjust them or select sensitivity presets. In the expandable row defined by D-015, show how each observation contributed to the total, why points were counted or excluded, and how the total maps to the displayed priority using the applicable score range. The instructor retains the review decision under D-021.
- **Why:** Instructors can understand and question the priority of a case without having to configure the algorithm.
- **Evidence:** Project owner approval of option A on 2026-12-28. Example values were illustrative. Numerical calibration and pilot permissions remain under [Q-004](../OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect).
- **Source:** user · confidence high

## D-027 · Generate accessible review explanations from predefined templates
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Generate short, non-accusatory messages from the [Romanian template catalog](../../FRAUD-DETECTION.md#instructor-message-templates) without an AI service. Fill in only authorized observations and known values. Distinguish observations from possible explanations. Where relevant, offer a plausible legitimate explanation and a practical check. For failed attempts, include whether a valid code subsequently confirmed attendance when known. Combine explanations for related observations where possible while preserving separate contributions under D-026.
- **Scope:** Use everyday language in the main view. Reserve technical terminology for the optional detail in D-028. A label or example does not authorize detection, thresholds or data collection.
- **Why:** Instructors need to understand what happened and what they can check without inferring intent from a signal.
- **Evidence:** Project owner approval on 2026-12-28 for [issue #26](https://github.com/AlexBarac7/CourseAttendance/issues/26). Detection and pilot limits remain in Q-004.
- **Source:** user · confidence high

## D-028 · Organize instructor review information in progressive disclosure levels
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Extend the collapsed row in D-015 with review priority alongside the score and a visible expansion indicator. Keep independent expansion so multiple students can be reviewed at once. In the expanded row, present D-027 explanations and recommendations alongside the contributions, applicable score range and available histories defined by D-015 and D-026.
- **Technical detail:** Within the expanded row offer an optional disclosure labeled “Cum a identificat aplicația această situație?” for the detection method and its limitations. The instructor can complete a review without opening it. Never expose raw identifiers, pseudonyms, cryptographic secrets or other sensitive technical data at any level.
- **Why:** The first two levels support routine review while interested instructors can examine the method.
- **Evidence:** Project owner approval on 2026-12-28 for issue #26. See the [roster design](../../design/README.md#instructor-review-roster).
- **Source:** user · confidence high

## D-029 · Filter the instructor roster by attendance and review status
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Above the session roster offer “Toți” (default), “Prezenți”, “Absenți” and “De verificat”. Include each category's student count in its label. Count late arrivals as present. Review membership is independent of attendance, so a present student may also need review. Use only approved review criteria.
- **State:** Distinguish students who have yet to check in during an active session from final absences. Preserve pending validation under D-023. See [Q-008](../OPEN-QUESTIONS.md#q-008--how-should-the-instructor-roster-handle-unresolved-review-states) for unresolved filter behavior.
- **Why:** Instructors can find students quickly without mistaking an outstanding check-in or a review flag for an absence.
- **Evidence:** Project owner approval on 2026-12-28 for issue #26.
- **Source:** user · confidence high

## D-030 · Present review priorities and data availability with accessible semantic labels
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Label the advisory score “Prioritate de verificare”. It conveys review priority and has no statistical probability interpretation. Apply the [four named priorities and neutral availability treatment](../../design/README.md#instructor-review-roster) within D-014. Use compact text labels and distinguish the three evidence states specified there. Keep session context separate from individual scores under D-019 and D-021.
- **Scope:** Preserve the zero contribution of missing optional data under D-015 and the indistinguishable unavailable outcomes under D-020. Numeric bands and weights remain open in Q-004. See Q-008 for availability criteria.
- **Why:** Instructors need to tell what the application could evaluate before interpreting a score.
- **Evidence:** Project owner approval on 2026-12-28 for issue #26.
- **Source:** user · confidence high

## D-031 · Change the absence filter when attendance closes
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** While check-in is open, label the third filter in D-029 “Neînregistrați” and count roster students who have yet to check in or be marked present. When the instructor closes the session or it expires, change that filter to “Absenți” and mark the remaining unregistered students absent. Keep attempts awaiting validation under D-023 separate from both counts. Closing the session alone cannot turn those attempts into absences.
- **Why:** The instructor can see who still needs to check in and then see the resulting absences in the same place.
- **Evidence:** Project owner approval of option A for the active-session filter in Q-008 on 2026-12-28.
- **Source:** user · confidence high

## D-032 · Filter unresolved reviews by priority and instructor outcome
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Under D-029, include unresolved cases with medium, high or very high review priority in “De verificat” and its count. Low priority alone does not qualify. Its observations remain accessible in “Toți”. Under D-021, remove the case from the filter when the instructor confirms or dismisses the suspicion. Keep a deferred case in the filter.
- **History:** Preserve the original score and review history according to the applicable retention policy. Removing a case from the filter does not erase its record or extend its retention period.
- **Why:** Instructors can focus on pending decisions and still consult the original basis for a completed review.
- **Evidence:** Project owner approval of option B and all four review behaviors on 2026-12-28 under Q-008. Numerical thresholds and pilot retention remain under Q-004.
- **Source:** user · confidence high

## D-033 · Classify review availability by essential checks
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** When review is enabled, classify the evaluation as complete if all essential checks ran and limited if any essential check could not run. An unavailable session browser identifier or a technical failure preventing an essential check makes the evaluation limited. Optional location does not affect completeness, whether declined, unavailable or imprecise. Keep disabled checks distinct from limited checks under D-030.
- **Privacy:** Do not reveal why location is unavailable. Missing information adds no points and limited availability alone does not raise review priority.
- **Why:** The instructor can recognize gaps in essential checks without treating a student's privacy choice as a warning.
- **Evidence:** Project owner approval of option B for availability in Q-008 on 2026-12-28. See D-015, D-016 and D-020.
- **Source:** user · confidence high

## D-034 · Start authorized review checks automatically for every session
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Automatically start authorized fraud checks for every attendance session. Instructors cannot disable them. Defer checks that require synchronization until the necessary session data is available. Preserve per-session location consent under D-020 and the availability distinctions in D-033.
- **Scope:** Automatic activation grants no permission to collect pilot data. Only mechanisms authorized for the current context may run under Q-004.
- **Why:** Instructors can start attendance without configuring review checks or managing data permissions.
- **Evidence:** Project owner approval of automatic activation without an instructor switch on 2026-12-28.
- **Source:** user · confidence high

## D-035 · Hide review controls when no checks are authorized
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** If the university authorizes no fraud checks for a session, hide the score and review priority columns and the “De verificat” filter. Show the [inactive checks message](../../design/README.md#instructor-review-roster) once above the roster. Limited evidence under D-033 and deferred checks under D-034 do not trigger this exception.
- **Why:** One session notice explains why scores are unavailable without implying that students were evaluated.
- **Evidence:** Project owner approval of the remaining Q-008 display rule for [issue #26](https://github.com/AlexBarac7/CourseAttendance/issues/26) on 2026-12-28.
- **Source:** user · confidence high
