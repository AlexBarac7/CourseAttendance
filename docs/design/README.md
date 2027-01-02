# ePrezent · Portal Universitar

These mockups use isolated browser fixtures. The projection uses a non-session QR placeholder. No account credentials, real attendance records or live codes belong here.

| Screen | Layout | Primary action |
| --- | --- | --- |
| [Welcome](home.png) · [Mobile](home-mobile.png) | Centered wordmark and three attendance highlights over indigo waves | Go to sign-in |
| [Sign-in](login.png) · [Mobile](login-mobile.png) | Translucent form with persistent labels and a single sign-in method | Sign in |
| [Instructor](instructor.png) | Course navigation below the brand, account at the bottom of the navy sidebar, course and group selection, chronological rows | Start attendance |
| [Roster](roster.png) | Course and workbook inputs above the account status table | Import a workbook |
| [Session](session.png) | Attendance count, late arrivals and individual status labels | Project a QR code |
| [Student](student.png) | Active sessions first, history by subject, bottom navigation | Choose a session |
| [Student footer](student-footer.png) | End of the timetable above the fixed mobile navigation | Return to a workspace via the bottom bar |
| [Scanner](scanner.png) | One column, camera above manual entry | Scan or enter six digits |
| [Projection](projection.png) | White QR area, tabular digits, countdown, no global navigation | Read the code |

The [public pages](../../app/components/layout/public-page.tsx) share a decorative background and footer. Only the [home page](../../app/page.tsx) shows attendance highlights. The sign-in form stays centered at all screen sizes.

The shared [footer](../../app/components/layout/footer.tsx) follows page content on public and authenticated screens. The projection omits it. The authenticated workspace uses a soft indigo gradient with curved accents at opposite corners behind the content, and the navy sidebar fades into a deeper indigo.

Use the palette and type scale in [globals.css](../../app/globals.css). Use the light indigo surface for selection and the darker indigo for actions. Labels and icons distinguish states without relying on color. On small screens the instructor menu becomes a modal drawer. Both student scan shortcuts open the camera and manual entry screen at /scaneaza. The student can exit to the active sessions section. A successful or pending submission returns there and highlights the session.

## Manual attendance

Each roster row can expand even when scoring is disabled. Put **Modifică prezența**
and its history outside the signal review form. Show the official reason selector
and internal notes separately. Require a note for **Alt motiv**. On a closed
session, show **Neînregistrați** only for unresolved later additions and explain
why their status is pending. See [D-070](../agents/DECISIONS.md#d-070--keep-earlier-sessions-unresolved-for-students-added-after-closure).

## Instructor review roster

The [local review panel](../../app/prezenta/[id]/review-details.tsx) provides the synthetic workflow for [issue #26](https://github.com/AlexBarac7/CourseAttendance/issues/26). Follow [D-028](../agents/decisions/fraud-review.md#d-028--organize-instructor-review-information-in-progressive-disclosure-levels), [D-029](../agents/decisions/fraud-review.md#d-029--filter-the-instructor-roster-by-attendance-and-review-status) and [D-030](../agents/decisions/fraud-review.md#d-030--present-review-priorities-and-data-availability-with-accessible-semantic-labels).

The session mockup predates the review controls. See the [acceptance checks](../FRAUD-DETECTION.md#instructor-review-acceptance) for the current panel.

On phones, filters wrap into two columns. Each instructor row pairs the student name with **Vezi detalii** or **Ascunde detaliile**. Keep the observation and suggested check above the decision form. Put technical timing inside the optional disclosure. Explain the effect of the selected action before saving. Keep the separate **Modifică prezența** control below the review. Return focus to the result message after saving, including when a case leaves the current filter.

Under [D-074](../agents/DECISIONS.md#d-074--help-instructors-find-and-continue-pending-reviews), **Caută student** matches name fragments in any order, ignoring case and diacritics. Show matching results separately from filter totals. **Șterge căutarea** restores the current filter. **De verificat** lists higher scores first and keeps roster order for ties. After a decision, **Următorul caz** names the next matching pending student and opens their details on request. Move keyboard focus to their details control.

[Individual history](../ATTENDANCE.md#instructor-access-to-individual-history) has its own link beside each student's name. The modal uses a right-hand panel on desktop and a full screen on phones. Keep the close button visible while scrolling. The panel filters meetings independently of the roster filter.

Keep primary decision buttons white on indigo, including on hover. Scope the indigo text style to the expansion controls.

Keep the selected filter indigo and the row background neutral. Place the count inside each filter label. In the collapsed row, group the score with its priority and keep the expansion control visible. Put the optional technical disclosure inside the expanded content, after the plain-language [observations](../FRAUD-DETECTION.md#instructor-message-templates). Present contextual observations in a separate session area.

Use compact badges with the full priority name in text. A colored dot is optional. Limit semantic colors to the badges and check contrast and readability during implementation.

| Label | Background | Text | Border |
|---|---|---|---|
| Redusă | `#ECFDF5` | `#047857` | `#A7F3D0` |
| Medie | `#FFFBEB` | `#A16207` | `#FDE68A` |
| Ridicată | `#FFF7ED` | `#C2410C` | `#FED7AA` |
| Foarte ridicată | `#FEF2F2` | `#B91C1C` | `#FECACA` |
| Informații limitate sau indisponibile | `#F1F5F9` | `#475569` | `#CBD5E1` |

Gray communicates availability separately from the four priority levels. Use distinct text for each state.

| Evaluation state | Instructor message |
|---|---|
| Complete checks, no signals | Nu au fost detectate semnale de suspiciune. |
| Limited checks, no signals in available data | Nu au fost detectate semnale în datele disponibile. |
| Waiting for synchronized evidence | În așteptarea sincronizării · Scor provizoriu |
| Checks disabled | Verificările antifraudă nu sunt active pentru această sesiune. |

[D-033](../agents/decisions/fraud-review.md#d-033--classify-review-availability-by-essential-checks) defines the evaluation states. [D-035](../agents/decisions/fraud-review.md#d-035--hide-review-controls-when-no-checks-are-authorized) defines the roster layout when no checks are authorized.
