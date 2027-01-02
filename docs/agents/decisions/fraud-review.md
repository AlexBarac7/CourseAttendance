# Fraud review

## D-015 · Explain advisory scores in expandable instructor roster rows
- **Status:** approved
- **Date:** 2026-12-23
- **Confirmed:** 2026-12-29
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
- **Confirmed:** 2026-12-29
- **Rule:** In synthetic evaluation, emit a single contextual observation per attendance session and matched code generation when two distinct accounts have accepted check-ins with complete, valid pseudonyms and both their network prefixes and IP countries differ. Exclude incomplete rows without penalty. Never attribute suspicion to an individual or change attendance automatically.
- **Why:** A shared code generation can involve many accounts. A different exit country can reflect a VPN or roaming. Counting pairs or singling out a minority connection could mislead the instructor.
- **Evidence:** Project owner approval of [issue #23](https://github.com/AlexBarac7/CourseAttendance/issues/23) stage B on 2026-12-26. See [network divergence](../../FRAUD-DETECTION.md#network-divergence), D-015, D-018 and [Q-004](../OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect).
- **Source:** user · confidence high

## D-020 · Ask for optional location per session and retain only the classification
- **Status:** superseded-by D-050
- **Date:** 2026-12-26
- **Rule:** Explain the purpose and let the student opt in separately for each attendance session, even when the browser remembers permission. Use coordinates and reported accuracy transiently. Retain only `inside`, `outside`, `uncertain` or `unavailable`. If accuracy is insufficient or the uncertainty area touches the boundary, classify as uncertain. Refusal and technical failure look identical to the instructor. Neither unavailable nor uncertain readings contribute points. Check-in remains available in every case.
- **Pilot scope:** Prefer the lab building with a surrounding margin, subject to instructor confirmation. Confirm the building, margin, campus boundary and accuracy criteria under Q-004. Being outside the building zone alone cannot establish that someone is off campus. A classification alone cannot measure distance between devices.
- **Why:** A student controls each use of location. Imprecise readings near a boundary can place someone on either side.
- **Evidence:** Project owner approval of section 1 on 2026-12-26 for [issue #24](https://github.com/AlexBarac7/CourseAttendance/issues/24). Real collection remains pending Q-004.
- **Source:** user · confidence high

## D-021 · Restrict fraud review to assigned instructors and explain decisions to students
- **Status:** approved
- **Date:** 2026-12-26
- **Confirmed:** 2026-12-29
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
- **Confirmed:** 2026-12-29
- **Rule:** The project team sets signal weights and review priority thresholds. Instructors cannot adjust them or select sensitivity presets. In the expandable row defined by D-015, show how each observation contributed to the total, why points were counted or excluded, and how the total maps to the displayed priority using the applicable score range. The instructor retains the review decision under D-021.
- **Why:** Instructors can understand and question the priority of a case without having to configure the algorithm.
- **Evidence:** Project owner approval of option A on 2026-12-28. Example values were illustrative. Numerical calibration and pilot permissions remain under [Q-004](../OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect).
- **Source:** user · confidence high

## D-027 · Generate accessible review explanations from predefined templates
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** Generate short, non-accusatory messages from the [Romanian template catalog](../../FRAUD-DETECTION.md#instructor-message-templates) without an AI service. Fill in only authorized observations and known values. Distinguish observations from possible explanations. Where relevant, offer a plausible legitimate explanation and a practical check. For failed attempts, include whether a valid code subsequently confirmed attendance when known. Combine explanations for related observations where possible while preserving separate contributions under D-026.
- **Scope:** Use everyday language in the main view. Reserve technical terminology for the optional detail in D-028. A label or example does not authorize detection, thresholds or data collection.
- **Why:** Instructors need to understand what happened and what they can check without inferring intent from a signal.
- **Evidence:** Project owner approval on 2026-12-28 for [issue #26](https://github.com/AlexBarac7/CourseAttendance/issues/26). Detection and pilot limits remain in Q-004.
- **Source:** user · confidence high

## D-028 · Organize instructor review information in progressive disclosure levels
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** Extend the collapsed row in D-015 with review priority alongside the score and a visible expansion indicator. Keep independent expansion so multiple students can be reviewed at once. In the expanded row, present D-027 explanations and recommendations alongside the contributions, applicable score range and available histories defined by D-015 and D-026.
- **Technical detail:** Within the expanded row offer an optional disclosure labeled “Cum a identificat aplicația această situație?” for the detection method and its limitations. The instructor can complete a review without opening it. Never expose raw identifiers, pseudonyms, cryptographic secrets or other sensitive technical data at any level.
- **Why:** The first two levels support routine review while interested instructors can examine the method.
- **Evidence:** Project owner approval on 2026-12-28 for issue #26. See the [roster design](../../design/README.md#instructor-review-roster).
- **Source:** user · confidence high

## D-029 · Filter the instructor roster by attendance and review status
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** Above the session roster offer “Toți” (default), “Prezenți”, “Absenți” and “De verificat”. Include each category's student count in its label. Count late arrivals as present. Review membership is independent of attendance, so a present student may also need review. Use only approved review criteria.
- **State:** Distinguish students who have yet to check in during an active session from final absences. Preserve pending validation under D-023. See [Q-008](../OPEN-QUESTIONS.md#q-008--how-should-the-instructor-roster-handle-unresolved-review-states) for unresolved filter behavior.
- **Why:** Instructors can find students quickly without mistaking an outstanding check-in or a review flag for an absence.
- **Evidence:** Project owner approval on 2026-12-28 for issue #26.
- **Source:** user · confidence high

## D-030 · Present review priorities and data availability with accessible semantic labels
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** Label the advisory score “Prioritate de verificare”. It conveys review priority and has no statistical probability interpretation. Apply the [four named priorities and neutral availability treatment](../../design/README.md#instructor-review-roster) within D-086. Use compact text labels and distinguish the three evidence states specified there. Keep session context separate from individual scores under D-019 and D-021.
- **Scope:** Preserve the zero contribution of missing optional data under D-015 and the indistinguishable unavailable outcomes under D-050. See D-036 for priority bands and D-033 for availability criteria.
- **Why:** Instructors need to tell what the application could evaluate before interpreting a score.
- **Evidence:** Project owner approval on 2026-12-28 for issue #26.
- **Source:** user · confidence high

## D-031 · Change the absence filter when attendance closes
- **Status:** superseded-by D-070
- **Date:** 2026-12-28
- **Rule:** While check-in is open, label the third filter in D-029 “Neînregistrați” and count roster students who have yet to check in or be marked present. When the instructor closes the session or it expires, change that filter to “Absenți” and mark the remaining unregistered students absent. Keep attempts awaiting validation under D-023 separate from both counts. Closing the session alone cannot turn those attempts into absences.
- **Why:** The instructor can see who still needs to check in and then see the resulting absences in the same place.
- **Evidence:** Project owner approval of option A for the active-session filter in Q-008 on 2026-12-28.
- **Source:** user · confidence high

## D-032 · Filter unresolved reviews by priority and instructor outcome
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** Under D-029, include unresolved cases with medium, high or very high review priority in “De verificat” and its count. Low priority alone does not qualify. Its observations remain accessible in “Toți”. Under D-021, remove the case from the filter when the instructor confirms or dismisses the suspicion. Keep a deferred case in the filter.
- **History:** Preserve the original score and review history according to the applicable retention policy. Removing a case from the filter does not erase its record or extend its retention period.
- **Why:** Instructors can focus on pending decisions and still consult the original basis for a completed review.
- **Evidence:** Project owner approval of option B and all four review behaviors on 2026-12-28 under Q-008. Numerical thresholds and pilot retention remain under Q-004.
- **Source:** user · confidence high

## D-033 · Classify review availability by essential checks
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** When review is enabled, classify the evaluation as complete if all essential checks ran and limited if any essential check could not run. An unavailable session browser identifier or a technical failure preventing an essential check makes the evaluation limited. Optional location does not affect completeness, whether declined, unavailable or imprecise. Keep disabled checks distinct from limited checks under D-030.
- **Privacy:** Do not reveal why location is unavailable. Missing information adds no points and limited availability alone does not raise review priority.
- **Why:** The instructor can recognize gaps in essential checks without treating a student's privacy choice as a warning.
- **Evidence:** Project owner approval of option B for availability in Q-008 on 2026-12-28. See D-015, D-016 and D-050.
- **Source:** user · confidence high

## D-034 · Start authorized review checks automatically for every session
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** Automatically start authorized fraud checks for every attendance session. Instructors cannot disable them. Defer checks that require synchronization until the necessary session data is available. Preserve per-session location consent under D-050 and the availability distinctions in D-033.
- **Scope:** Automatic activation grants no permission to collect pilot data. Only mechanisms authorized for the current context may run under Q-004.
- **Why:** Instructors can start attendance without configuring review checks or managing data permissions.
- **Evidence:** Project owner approval of automatic activation without an instructor switch on 2026-12-28.
- **Source:** user · confidence high

## D-035 · Hide review controls when no checks are authorized
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** If the university authorizes no fraud checks for a session, hide the score and review priority columns and the “De verificat” filter. Show the [inactive checks message](../../design/README.md#instructor-review-roster) once above the roster. Limited evidence under D-033 and deferred checks under D-034 do not trigger this exception.
- **Why:** One session notice explains why scores are unavailable without implying that students were evaluated.
- **Evidence:** Project owner approval of the remaining Q-008 display rule for [issue #26](https://github.com/AlexBarac7/CourseAttendance/issues/26) on 2026-12-28.
- **Source:** user · confidence high

## D-036 · Cap review scores and assign four priority bands
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** Use a 0–100 review score. Cap the total at 100 even when the counted contributions exceed 100. Assign “Redusă” for 0–19, “Medie” for 20–49, “Ridicată” for 50–74 and “Foarte ridicată” for 75–100. Apply the [approved badge colors](../../design/README.md#instructor-review-roster) under D-030 and the review filter rules in D-032.
- **Scope:** These are the initial experimental bands for pilot evaluation. Signal weights remain open in Q-004.
- **Why:** A shared scale lets instructors see how each score maps to a review priority.
- **Evidence:** Project owner approval of the score cap, four ranges and corresponding colors on 2026-12-28.
- **Source:** user · confidence high

## D-037 · Assign 40 points for a shared browser profile
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Assign 40 review points to each account with the shared-profile observation defined in D-017. Count it once per account per session regardless of how many other accounts shared that profile. This observation alone gives medium priority under D-036.
- **Why:** Sharing a browser profile warrants review but may reflect a borrowed device. The observation cannot identify who used it.
- **Evidence:** Project owner approval of the experimental shared-profile weight on 2026-12-28. Q-004 still governs pilot permissions and calibration.
- **Source:** user · confidence high

## D-038 · Add 20 points for rapid check-ins on a shared browser profile
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Add 20 points to the D-037 score once per account per session when that account meets the rapid check-in condition in D-017. This includes simultaneous check-ins and intervals of exactly one second. Multiple qualifying neighbors do not increase the contribution. Together these observations yield 60 points and high review priority under D-036.
- **Why:** The additional points reflect timing alone. Network delays can bring server timestamps closer together, so the instructor still needs to assess the circumstances.
- **Evidence:** Project owner approval of the experimental timing contribution and combined score on 2026-12-28.
- **Source:** user · confidence high

## D-039 · Assign 10 points once per session for a stale code
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Assign 10 review points per student per session if at least one evaluated attempt is recorded as `stale_code` (a match two generations old with no valid match). Additional stale attempts contribute no further points. An `invalid_code` outcome does not qualify. Preserve the contribution if a later valid code confirms attendance and show that outcome under D-027.
- **Why:** Slow entry or network delay can explain an expired code. A single limited contribution keeps repeated stale attempts from inflating this signal.
- **Evidence:** Project owner approval of the experimental weight and per-session limit on 2026-12-28. See the [attempt classifications](../../FRAUD-DETECTION.md#attempt-journal).
- **Source:** user · confidence high

## D-040 · Assign 15 points for repeated invalid code attempts
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Assign 15 review points once per student per session when at least three user submissions result in `invalid_code` within 60 seconds. Use server timestamps. Exclude automatic retries, duplicate requests and all other outcomes, including `stale_code` and `rate_limited`. Additional qualifying attempts or intervals do not increase the contribution.
- **Why:** Allow occasional typing errors and keep stale attempts separate under D-039. A student meeting both rules receives 25 points from the two signals together.
- **Evidence:** Project owner approval of the experimental threshold, exclusions and weight on 2026-12-28. See the [attempt journal](../../FRAUD-DETECTION.md#attempt-journal).
- **Source:** user · confidence high

## D-041 · Assign 50 points for an outside-campus classification
- **Status:** superseded-by D-050
- **Date:** 2026-12-28
- **Rule:** Assign 50 review points only when the student opts in for the session and the device location qualifies as `outside` under D-020. The `inside`, `uncertain` and `unavailable` classifications contribute zero. This signal alone gives high review priority under D-036. The instructor retains the attendance decision under D-021.
- **Why:** A sufficiently precise outside-campus reading warrants review, but location errors remain possible and the device location cannot establish who held it.
- **Evidence:** Project owner approval of the experimental weight on 2026-12-28. Q-004 still governs pilot permission, campus boundaries and accuracy criteria.
- **Source:** user · confidence high

## D-042 · Report geographic divergence as session context only
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** When a reliable, approved comparison establishes that devices using the same code in a session were far apart, inform the assigned instructor at session level. Assign zero individual points for this observation. A qualifying outside-campus classification under D-050 still contributes 50 points without any geographic divergence bonus.
- **Scope:** Keep this observation inactive until the comparison method and permissions are resolved under Q-004. D-050 still applies. Campus classifications and network differences alone cannot establish distance.
- **Why:** Distance between devices cannot identify who attended class. Scoring the same underlying location evidence twice would inflate the review priority.
- **Evidence:** Project owner approval of separate geographic observations and zero individual points for distance between participants on 2026-12-28.
- **Source:** user · confidence high

## D-043 · Sum eligible contributions and explain score capping
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-30
- **Rule:** For each student and session, sum the eligible individual contributions once each under D-015 and D-037 through D-042. Exclude session context under D-019 and D-042. Compute the final score as `min(100, sum)` and use that score for the D-036 priority band.
- **Instructor view:** Keep every contribution visible in the D-026 breakdown even when the sum exceeds 100. Show the uncapped sum and explain why the final score stops at 100.
- **Why:** Instructors can reconcile the displayed score with all counted observations, including those beyond the cap.
- **Evidence:** Project owner approval of the formula and cap explanation on 2026-12-28.
- **Source:** user · confidence high

## D-044 · Confirm false positives per signal when dismissing a suspicion
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** When the assigned instructor dismisses an individual suspicion under D-021, preselect all individual signals in that case as possible false positives. Let the instructor change each selection before confirming the dismissal. Record only the signals still selected at confirmation as false positives. An unchecked signal does not establish fraud. Keep session context separate under D-019 and D-042.
- **Why:** The instructor can confirm a common explanation once while distinguishing signals that merit different assessments.
- **Evidence:** Project owner approval of option C on 2026-12-28. The [measurement plan](../../FRAUD-DETECTION.md#proposed-false-positive-measurement) remains open under Q-004.
- **Source:** user · confidence high

## D-045 · Show pilot false positive rates in optional signal details
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** Document each signal's measured false positive rate in `PILOT.md`. When available, show the same aggregate pilot estimate to the assigned instructor in the optional “Cum a identificat aplicația această situație?” section under D-028. Keep the main roster free of these statistics.
- **Why:** Instructors can consult a signal's observed limitations without adding a step to routine review. The rate describes pilot performance and cannot establish the probability of fraud in an individual case.
- **Evidence:** Project owner approval of display option B on 2026-12-28. The [measurement method](../../FRAUD-DETECTION.md#proposed-false-positive-measurement) remains open in Q-004.
- **Source:** user · confidence high

## D-046 · Calculate false positive rates per signal
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** For each signal, calculate `100 × eligible legitimate cases incorrectly flagged / all eligible legitimate cases`. Include verified legitimate cases without an alert in the denominator. Count each case once per signal. Exclude unverified cases until resolved, evaluate deliberate fraud trials separately and exclude cases without usable location data from location-based rates.
- **Reporting:** Under D-045, show the percentage with the number of false positives and the total eligible legitimate cases. Show “Date indisponibile” when the denominator is zero. Report zero percent only when at least one eligible legitimate case was evaluated and none was incorrectly flagged.
- **Why:** Counts let instructors interpret the pilot estimate in light of the sample size.
- **Evidence:** Project owner approval of the formula, exclusions and reporting rules on 2026-12-28. Confirm [signal-specific eligibility](../../FRAUD-DETECTION.md#proposed-false-positive-measurement) with the instructor under Q-004.
- **Source:** user · confidence high

## D-047 · Identify each student submission across automatic retries
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Assign a unique attempt ID to each student-initiated check-in submission. Reuse that ID for automatic retries of the same submission. Count the submission at most once per student and session toward D-040, including when retries arrive concurrently. A new student action receives a new ID even when the code is unchanged.
- **Why:** Resending one request after a connection problem must not inflate the invalid-attempt count. D-013 still limits attendance to one check-in per student per session.
- **Evidence:** Project owner approval of option A on 2026-12-28. See the [attempt journal](../../FRAUD-DETECTION.md#attempt-journal).
- **Source:** user · confidence high

## D-048 · Update review scores live and recompute at session close
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** During an active session, update the score and priority of every affected student in real time as authorized observations become available. On manual closure or expiry, recompute all session scores from the available evidence under D-043. Repeating the calculation with unchanged evidence must yield the same scores without adding previous totals. Apply D-034 to checks awaiting synchronization.
- **Scope:** Recalculation preserves the instructor's attendance decisions and review history under D-021 and D-032.
- **Why:** Instructors can investigate new signals while students are present and check the whole roster for consistent scores at closure.
- **Evidence:** Project owner approval of option C on 2026-12-28.
- **Source:** user · confidence high

## D-049 · Reopen dismissed reviews only for new individual signals
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-29
- **Rule:** After an instructor dismisses a suspicion, reopen review for new individual signals, including those discovered during later synchronization. Recomputing unchanged observations under D-048 does not reopen a case. Calculate the new priority from the new signals alone. Preserve the earlier score, observations and decision in the review history under D-032. Keep attendance unchanged until the instructor decides otherwise.
- **Instructor view:** Apply D-032 and D-036 without exception after dismissal. A new score below 20 remains visible in “Toți”. Return the student to “De verificat” and its count when new signals alone reach at least 20 points. Indicate that new information arrived after the last review, show the prior decision time and identify the new observations separately. Session context alone cannot reopen an individual case.
- **Why:** The instructor can assess new evidence without reviewing the same observations twice or losing the earlier decision.
- **Evidence:** Project owner approval of reopening option B and confirmation of the standard filter threshold (option A) on 2026-12-28.
- **Source:** user · confidence high

## D-050 · Score uncertain lab distance separately from outside campus
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-30
- **Consent:** Explain the purpose and request a separate opt-in for each session even if the browser remembers permission. Allow check-in in every case. Process coordinates, distance and reported accuracy transiently. Retain only the resulting classification. Show refusal and technical failure identically as unavailable, with zero points.
- **Rule:** Use the reported accuracy without a fixed maximum error cutoff. If the uncertainty area touches or crosses the 100 m lab boundary, keep the reading uncertain. Assign 20 points only when its estimated distance from the lab center exceeds 100 m. An uncertain estimate at or below 100 m contributes zero. Distinguish the two uncertain classifications without retaining the distance.
- **On campus:** When the device is classified as inside campus and the entire uncertainty area lies beyond the 100 m lab radius, assign 20 points once. Distinguish this classification from an uncertain lab distance in the instructor explanation. Location alone cannot establish that someone forwarded the code.
- **Campus:** Assign 50 points for a conclusive outside-campus classification only when the uncertainty area lies entirely outside the confirmed campus boundary. Never add the 20 and 50 contributions together. The lab radius alone cannot establish that a device is outside campus. A location classification cannot establish distance between devices.
- **Why:** Give the instructor a medium-priority prompt for an uncertain estimate beyond the lab radius while making the uncertainty explicit. Attendance remains subject to D-021.
- **Evidence:** Project owner selection of the 20-point option on 2026-12-28, superseding D-020 and D-041. The owner also approved option B for the on-campus case on 2026-12-28. Pilot permissions, the lab center and campus coverage remain under Q-004.
- **Source:** user · confidence high

## D-051 · Center the lab radius on the scheduled building
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-30
- **Rule:** Assign each building a fixed reference point. Associate the meeting with its building during scheduling under D-009. Use that building's coordinates as the center of the 100 m radius in D-050. Starting attendance requires no instructor location permission or repeated selection of the building.
- **Why:** The same review rule can apply across multiple buildings without adding steps at the start of class.
- **Evidence:** Project owner approval of option C on 2026-12-28. Confirm the actual pilot building and its coordinates under Q-004.
- **Source:** user · confidence high

## D-052 · Let instructors propose buildings for administrator approval
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** Instructors can propose new buildings, including temporary venues at other faculties. Administrators maintain building records and coordinates, verify proposals and approve additions. An assigned instructor can change a single meeting to another approved building without changing the rest of the series under D-008 and D-009. Use the selected building's reference point under D-051.
- **Why:** Renovations can move a lab to another faculty at short notice. A one-off change should leave the usual venue and its coordinates intact.
- **Evidence:** Project owner approval of option C and the renovation scenario on 2026-12-28.
- **Source:** user · confidence high

## D-053 · Skip location checks for a meeting moved to an unapproved building
- **Status:** approved
- **Date:** 2026-12-28
- **Confirmed:** 2026-12-28
- **Rule:** If a meeting moves before the new building is approved under D-052, let the instructor run attendance without waiting for approval. Automatically skip geolocation for that occurrence only. Do not request device location, evaluate against the previous building or assign location points. All other authorized checks continue under D-034.
- **Scope:** Leave the rest of the series unchanged for a temporary move. If the move becomes permanent, the administrator updates the location for future meetings. Later approval does not trigger retrospective location checks.
- **Why:** A last-minute relocation should allow normal attendance without penalizing students for an outdated reference point.
- **Evidence:** Project owner approval of option A and the permanent move workflow on 2026-12-28.
- **Source:** user · confidence high

## D-075 · Score uncertain campus membership beyond the lab radius
- **Status:** approved
- **Date:** 2026-12-30
- **Confirmed:** 2026-12-30
- **Rule:** When the entire accuracy area lies beyond the 100 m lab radius and intersects the campus boundary, report `uncertainCampus` and assign 20 points once. Explain that the device appears beyond the lab radius but campus membership remains uncertain. This complements D-050 and does not add to another location contribution.
- **Why:** The reading supports a lab distance warning but cannot establish that the device is outside campus.
- **Evidence:** The project owner approved option A for campus uncertainty and a synthetic polygon for testing. Q-004 still governs pilot use.
- **Source:** user · confidence high
