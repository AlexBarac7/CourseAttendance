# Online attendance

## Try a session

After the [Compose roster import](../README.md), open two separate browser profiles.
Use the demo instructor in one and the linked demo student in the other.

1. In the instructor profile, open **Vezi orarul**, choose the course and group and find the meeting.
   Keep the default 30 minutes or type another positive whole number. Select **Pornește prezența**.
   Repeating the request returns the active session without resetting its deadline.
2. Keep the roster on the instructor device. Open **Proiectează QR** in a separate tab or
   window and share only that tab. The projection contains the QR, the six digit code and
   the countdown. Stop sharing before returning to the roster.
3. In the student profile, open **Vezi orarul**. **Sesiuni active** lists sessions for all
   enrolled groups. It updates every four seconds while visible and on return to the tab.
   Open **Scanează QR** at the top of the timetable or **Scanare** in the bottom navigation.
   The per-session **Înregistrează prezența** link also opens the scanner.
   Select **Scanează QR** and allow camera access, or type the six digits including any leading
   zeros and select **Confirmă**. Camera access needs HTTPS or a trusted local browser context.
   The scanner decodes frames locally and sends only the selected session and submission data.
   For manual entry without a selected meeting, the server matches enrolled active sessions and
   today's prepared labs. If the code matches several sessions, scan the QR instead.
   Use **Înapoi la orar** to stop the camera and leave without submitting.
4. After check-in, the timetable shows **Prezent** or **Prezent cu întârziere** and the
   recorded time. After closure, select the course and group to see the result under the
   meeting. Repeating a submission returns **Prezență deja înregistrată**.
   The instructor panel refreshes every four seconds while active and while synthetic checks await synchronization after closure. Students without linked
   accounts remain on the roster. At closure the roster distinguishes absences from [late enrollment](#manual-corrections).
   The count includes late students. Times use Europe/Bucharest.
5. Select **Închide sesiunea** or let the deadline pass. Reopen the meeting in the timetable
   to consult the results. A new session after closure has its own secret and records.

## Manual corrections

1. As an assigned instructor, open a live session or its results. Expand the
   student's row and choose **Modifică prezența**. This works independently
   of scoring and before an imported student has a linked account.
2. Select a different status and a reason. **Alt motiv** requires an explanation.
   The reason category is visible to the student. The notes stay internal.
3. Save and inspect **Istoricul modificărilor**. Each correction keeps the
   previous and new state, instructor, student or pending roster identity, time,
   reason and notes. The session identifies the meeting and course. A stale
   submission returns HTTP 409. Refresh before deciding again.

An instructor may change an absence to present or late and vice versa.
A manual change keeps the original scan time if present. It creates no scan,
attempt, or fraud signal and keeps earlier review decisions. The student sees
the official changes and their reasons in the timetable history.

### Membership at closure

A linked student who joins during an active session can check in immediately.
At manual closure or expiry, a missing check-in for an existing group member
counts as absent. A later addition appears under **Neînregistrați** until
resolved and contributes neither an absence nor a score. The heading excludes
unresolved earlier memberships from its denominator. Reimporting the same
roster and linking an account preserve the earliest membership date and
pending corrections. The first import establishes membership even when the
account is linked later.

Under [D-071](agents/DECISIONS.md#d-071--preserve-historical-attendance-when-enrollment-time-is-unknown),
legacy memberships without a timestamp keep their historical coverage.
An independently verified exception can identify an earlier session without
inventing an enrollment timestamp. The local demo has one such exception.
Offline synchronization, semester eligibility and the Excel export are separate work.

## Instructor access to individual history

Under [D-072](agents/DECISIONS.md#d-072--open-individual-course-history-from-the-instructor-roster),
an assigned instructor can choose **Istoricul studentului** beside a name in
**Toți**, even with no pending cases. **Vezi detalii** remains specific to the
current session. History opens on the right or fills a phone screen. Close
with **Închide** or Escape to return to the same roster filter.

Choose **Toate**, **Absențe**, **Întârzieri** or **Cazuri semnalate** and expand
a meeting. Each session keeps its check-in time, corrections and authorized
review history. **Deschide sesiunea** links to an earlier session. The flagged
filter includes dismissed cases. **De verificat** counts pending reviews only.
Disabled review removes review data and controls. Student visibility is unchanged.

Only meetings with attendance sessions in this course and group appear.
A reopened meeting counts once under [D-073](agents/DECISIONS.md#d-073--count-the-latest-instructor-attendance-change-across-reopened-sessions).
The latest manual correction or confirmed absence across its sessions determines
the result in both histories. Without one, the earliest successful scan counts.
A dismissal, deferral or session without a scan does not cancel that result.
An open meeting without a result and unresolved late enrollments do not count
as absences. These totals do not determine exam eligibility.

The [private terms table](../supabase/migrations/20261229170000_attendance_terms.sql)
holds confirmed periods and allowances keyed by course. A single term matching
the selected meeting's scheduled date in Europe/Bucharest scopes the history
and enables the allowance indicator. With no unique match the panel shows
available course history without a limit. The migration seeds no policy or dates.
Open the panel again to refresh its data.

## Student attendance history

In **Vezi orarul**, open a subject under **Istoricul prezențelor**. Each enrolled
subject shows its total, including zero. Expand it to see the scheduled date and
time, group, attendance status and check-in time, newest meeting first. A late
arrival counts as one presence. If several sessions recorded attendance for the
same meeting, the history uses the [same rule as instructor totals](#instructor-access-to-individual-history)
and counts the meeting once. The list uses the same student data and refresh cycle as active
sessions. An absence explicitly recorded through [instructor review](FRAUD-DETECTION.md#local-review)
shows the official reason and does not increase the attendance count. The
history does not infer absences or exam eligibility.

## Integrity and timing

The [server](../app/attendance/server.ts) verifies the authenticated identity. The instructor
must be assigned to the course, and a student must have an enrollment for the meeting's group.
The API accepts a code and an optional submission UUID for retry identification. It derives identity, scheduled start and receipt
time independently of device input. A check-in at exactly ten minutes after the scheduled
start is on time. Later valid check-ins count as present with a late marker.

The [generator](../app/attendance/code.ts) uses HMAC SHA256 with a random 32 byte session
secret and the big endian eight byte counter floor(Unix milliseconds / 10000).
Dynamic truncation produces a six digit decimal code. The projected QR encodes the session
identifier and the same code. The API accepts the previous, current and next counters.
It never stores the rotating codes. A valid code can still be forwarded to another enrolled
student. A short code can also coincide across windows. Neither a scan nor a code establishes
physical presence.

The database clock after locking determines the validation instant. With relative times in
seconds, a code shown at 20 and received at 32 is one window old and valid. A code
shown at 29 and received at 41 is two windows old and rejected despite the same 12 second
delay. The phone clock has no role in this comparison. The browser test sets it 40 seconds
behind during a simulated camera scan.

The [migration](../supabase/migrations/20261221090000_attendance.sql) denies direct browser
writes. RLS permits a limited view of session metadata for scheduling. The server uses
the private database connection for transactions and explicitly checks course membership
in SQL. A shared session lock coordinates check-ins with manual closure. A transaction lock
serializes duplicate requests per student and session. The primary key also enforces
uniqueness. A retry returns the saved result even after closure. Expiry is enforced on
access without a scheduled job. The next opening records the expired session's closing time.

The online implementation allows five well formed attempts per student and session in
a minute starting with the first attempt. Further attempts return HTTP 429 until reset.
A successful check-in clears the counter. This operational guard stores a count and
window start, separate from scoring. Failed counters and session secrets
currently remain until their session is deleted. Review retention before a real pilot.

## Local verification

Follow the [README checks](../README.md#run-the-checks). With k6 on PATH, run the load
case alongside the local suite using the same synthetic fixtures.

```bash
RUN_ATTENDANCE_LOAD=1 RUN_SCORING_LOAD=1 node scripts/test-local.mjs
```

[Vitest](../tests/attendance-code.test.ts) covers simulated time and the late boundary.
[Playwright](../tests/attendance.spec.ts) exercises the API, PostgreSQL, manual entry and a
simulated camera fed by the projected image. The [k6 scenario](../tests/load/attendance.js)
sends 20 requests per second for ten seconds to the local production build. It repeats
one enrolled student's request and verifies exactly one saved row in PostgreSQL.
The scoring workload also exercises 200 distinct accounts. See the [issue 27 results](#issue-27-concurrency-and-load).

On 21 December 2026 the project owner confirmed that the hosted application accepted
a QR check-in scanned with a physical phone. Classroom latency, university identity, installation, offline
operation and pilot evidence remain outstanding.

### Local verification for issue 17

On 23 December 2026 the project owner tested Demo Networks Lab, group 31/1,
with synthetic instructor and student accounts on local Next.js and Supabase.
The working tree on `feat/classify-attendance-codes` included the uncommitted
[issue #17](https://github.com/AlexBarac7/CourseAttendance/issues/17) changes on top of `da7aa40`.

| Manual check | Observed result |
|---|---|
| Projection and manual entry | The projected code rotated and displayed six digits. The student input stopped at six digits. |
| Code age | The previous window's code (N−1) worked. A code from two rotations earlier (N−2) was rejected. |
| Attempt limit | The sixth attempt was blocked. After one minute the student could check in successfully. |
| Same student in two tabs | One submission registered attendance. The other showed “Prezență deja înregistrată” and the count stayed at one. |
| Session expiry | Submitting the last displayed code after expiry produced a session expiry message. |
| Both views | The instructor roster and the student's attendance view updated after check-in. |

The [check-in handler](../app/attendance/server.ts#L163) still calls `validCode()`.
The manual checks exercised that flow. They did not expose a classification or
measure request timing under load.

Separately, `npm test` passed all 41 [Vitest cases](../tests/attendance-code.test.ts)
locally, including 19 existing cases and 22 new ones. The new tests cover
`classifyCode()` at millisecond boundaries, leading zeros, malformed input and
all six simulated pairs of matching windows. The N+2, N−3 and arbitrary numeric
fixtures explicitly exclude matches in the four windows under test.

[The classifier](../app/attendance/code.ts#L20) prefers `current`, then `previous`,
then `next` when multiple windows match. It returns `stale` only when N−2 matches
and no accepted window does. A stale match alone cannot establish fraud.
Malformed or unmatched codes return `invalid`. Instructor alerts and pilot
measurements remain pending.

### Local load evidence, 21 December 2026

On the uncommitted attendance changes based on `2b2b948`, k6 v1.4.2 sent 200
requests in ten seconds to Next.js with local Supabase and PostgreSQL. One
request returned 201, 199 returned 200 and none failed. Mean latency was
12.87 ms, median 12.47 ms, p95 16.68 ms and maximum 23.71 ms.
The integration test verified exactly one persisted record. The complete run
passed all 38 Playwright cases including the load case. These figures describe local retries only.

## Synthetic scoring load

On 29 December 2026 the local working tree on `feature/attendance-scoring`
based on `559052c` ran `RUN_SCORING_LOAD=1 node scripts/test-local.mjs`.
The [Playwright workload](../tests/attendance.spec.ts) submitted one request
every 50 ms for 10 seconds per session against the production build and local
Supabase. It read the instructor roster at 1, 5 and 9 seconds and verified
the final roster against PostgreSQL. Account provisioning precedes timing.

| Workload | HTTP 201 | HTTP 200 | Failures | Saved records | Check-in p95 | Maximum | Elapsed |
|---|---:|---:|---:|---:|---:|---:|---:|
| One submission repeated 200 times | 1 | 199 | 0 | 1 | 23.8 ms | 36.1 ms | 9.971 s |
| 200 distinct enrolled accounts | 200 | 0 | 0 | 200 | 28.7 ms | 47.1 ms | 9.973 s |

These are loopback measurements with synthetic accounts. They do not measure
classroom connectivity, hosted latency or signal accuracy. The separate k6
workload was not run in this pass.

## Issue 27 concurrency and load

On 29 December 2026 the working tree based on `5de88f2` ran the
[local suite](../tests/attendance.spec.ts) with both load flags enabled.
The Next.js production build used Node.js 22.22.1 and local Supabase with
PostgreSQL 17.12. All requests used synthetic accounts on loopback. Account
setup preceded timing. Each workload sent 200 requests at 20 per second
in a separate session with scoring enabled.

| Workload | HTTP 201 | HTTP 200 | Failures | Saved records | p95 | Maximum | Last dispatch | Completion |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| k6 1.4.2 retry control | 1 | 199 | 0 | 1 | 32.01 ms | 51.24 ms | 10 s schedule | 10 s run |
| Playwright, one submission | 1 | 199 | 0 | 1 | 36.86 ms | 75.86 ms | 9.950 s | 9.977 s |
| Playwright, distinct students | 200 | 0 | 0 | 200 | 52.39 ms | 107.56 ms | 9.949 s | 9.994 s |

The k6 row reports the configured schedule and rounded run duration.
Playwright measured elapsed time from the start of the workload to the last
dispatch and the final response separately. The two retry runs each saved
one accepted attempt and one bounded duplicate with the same submission ID.
The distinct run saved 200 accepted attempts with 200 submission IDs and
200 distinct synthetic browser profiles.

At seconds 1, 5 and 9 the instructor saw 1, 1 and 1 attendance records for
retries and 20, 100 and 180 for distinct accounts. Each read showed one
synthetic 50 point case and 199 zero scores. The test checked contributions,
priority and pending state. After closure two roster reads agreed and every
saved status and scan time matched PostgreSQL. These measurements describe
local traffic only.

## Offline attendance

Open today's lab and wait for **Disponibil offline** before disconnecting. Reopen the
timetable on the same device, expand the lab and start attendance. Return from the
projection to the offline roster for manual changes. Select a status and reason. Add
an explanation for **Alt motiv**. The browser stores unsent changes separately from
the daily roster.

Students need internet access. The server verifies enrollment and the rotating code
at receipt. A prepared session shows **În curs de validare** until the instructor's
device synchronizes. The server uses the original receipt time and the actual opening,
closure and expiry times to accept or reject the scan.

Reopen the timetable as the original instructor to resume synchronization after a
restart or a change of day. A lost response triggers a retry with the same change IDs.
If another offline session is already active online, the second device waits for local
closure or expiry before retrying. Each session keeps its own projection interval and scans.
If the original device is lost, the assigned instructor can review pending attempts in
the meeting and record a manual decision with a reason.

### Reconcile independent sessions

For one meeting, the server combines compatible evidence once per student. Two valid
scans use the earliest receipt. A valid scan takes precedence over an empty record or
automatic absence. A manual presence takes precedence over a late scan.

A scan against an explicit absence, a manual late mark against an on-time scan, or
different manual outcomes require clarification. The instructor can open **În curs de
clarificare**, review both sources, choose **Clarifică prezența** and save a status and
reason. The original records and subsequent decisions remain in history. If the evidence
changes while the form is open, reload the roster before saving.

While unresolved, the case stays outside presence and absence totals, percentages and
threshold decisions. The same label appears in the student history, instructor report
and workbook. The report shows **De verificat** until the case is resolved.

### Local iPhone check on 2027-01-02

The owner scanned a projected QR on an iPhone using a synthetic student account and
returned to the timetable. The instructor roster showed one presence. In two runs
with browser developer tools set to offline, the server had already received the
session before the scan. The owner also saw an online timetable on exit and a
browser network error after repeated reloads. Those runs were inconclusive.

A separate local proxy then disconnected only the instructor's browser from the
application. The owner reopened the offline timetable, started and closed the
session, and saw one pending change. The iPhone showed **În curs de validare**.
PostgreSQL showed one pending attempt and no synchronized session. After restoring
access and refreshing, both views showed **Prezent**. The database confirmed a closed
session, one accepted attempt and one attendance record with the original receipt time.

The first visit to the alternate local origin required signing out and back in
before offline preparation succeeded. The cause remains unverified. The owner
opened the site in Safari, added it to the iPhone home screen and continued the
test from the icon. The owner confirmed that ePrezent opened in its own window
without the Safari address bar.

### Two instructor devices on 2027-01-02

The owner prepared the same synthetic meeting on a laptop and a second PC. The
database showed distinct device and session IDs. Both devices started offline.
The student scanned the laptop QR on the iPhone and saw **În curs de validare**.
The second PC recorded an explicit absence. The laptop synchronized first and
the student saw a late arrival. After the second PC synchronized, both views
showed **În curs de clarificare**.

Both devices had recorded their closing times locally, but the offline projection
had marked closure as already acknowledged. The two original times were recovered
from IndexedDB and replayed through the local synchronization function. The owner
resolved the case as present with the technical reason. PostgreSQL confirmed two
closed sessions, one original late scan, one manual absence and one resolution.
The laptop and iPhone displayed the final presence.

The [offline closure regression](../tests/offline.spec.ts) reproduced a missing
server closure and passed after the projection began queuing manual closure.
The original two-device run used manual recovery for both closing times. In a
follow-up on the same laptop with Microsoft Edge and the corrected build, the
owner opened and closed a new session offline and reconnected. The roster showed
a closed session with zero of one present. PostgreSQL confirmed that the prepared
session opened at 19:24:53.829 and closed at 19:25:21.499 Bucharest time on
2027-01-02, before expiry, with no scans or corrections. No manual recovery was
needed for this follow-up.

### Local release checks on 2027-01-02

Removing only the offline scope cookie reproduced a preparation failure while the
instructor remained signed in. In a separate release test, the server switched
from A to B while the service worker script was identical. The queued closure
synchronized once and three offline reloads succeeded, but Chrome still showed A.

The regression tests now verify that a signed-in instructor recovers a missing
scope on navigation and that a student cannot obtain it through that recovery path.
During online preparation the browser checks the offline page and stores its assets
before replacing the cached page. The tests cover three reloads of an updated page
and retention of the previous page when a new asset is unavailable.

The owner repeated both checks in Chrome after the fixes. Removing the scope
cookie left the instructor signed in and the lab was available offline. After
switching to B, reconnecting and reopening the lab online, the offline timetable
showed the B title after three reloads. PostgreSQL confirmed a single prepared
session closed before expiry. These results concern the local test builds.
