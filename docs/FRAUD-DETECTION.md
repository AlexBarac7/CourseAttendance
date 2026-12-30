# Attendance review and pilot data

**Synthetic checks implemented, 30 December 2026.** [PR #42](https://github.com/AlexBarac7/CourseAttendance/pull/42)
integrated [optional simulated location](#local-location-walkthrough) into QR
and manual attendance. Students can opt in separately for each session.
The server uses fictional readings to [classify seven outcomes](#synthetic-location-classification)
from distance, accuracy and campus boundaries. The [instructor review](#local-review)
explains the score. A signal alone never changes attendance.

The [online handler](../app/attendance/server.ts) validates submissions, limits
requests and writes the [private attempt journal](#attempt-journal). Local tests
cover [browser pseudonyms](#browser-pseudonyms) and [network divergence](#network-divergence)
using [synthetic network inputs](#network-evidence).

**Real device location collection remains disabled.** The app does not request
browser geolocation. We deferred real collection, building administration and
campus validation pending [institutional approval and verified site information](#location-limitations-and-pilot-approval).
Work on other requirements can continue. Automatic enforcement of retention
periods and automatic deletion of technical data remain **unimplemented**.
The [retention periods](#retention-and-deletion) are proposals.

**Pilot review remains open.** [Issue #24](https://github.com/AlexBarac7/CourseAttendance/issues/24)
tracks outstanding location work. [Issue #18](https://github.com/AlexBarac7/CourseAttendance/issues/18)
and [Q-004](agents/OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect)
remain open for the [instructor walkthrough](#instructor-walkthrough), feedback,
permitted inputs, access, consent, retention, deletion and measurement criteria.
Synthetic checks cannot establish real detection accuracy or pilot false positive rates.

## Local review

[PR #39](https://github.com/AlexBarac7/CourseAttendance/pull/39) closed
[#25](https://github.com/AlexBarac7/CourseAttendance/issues/25) and delivered
the initial instructor panel. [CI on main](https://github.com/AlexBarac7/CourseAttendance/actions/runs/52535279361)
passed, including production smoke checks. Scoring remains local and synthetic.
[Instructor review acceptance](#instructor-review-acceptance) covers local synthetic checks.

For the synthetic walkthrough use the local Supabase CLI stack and set
`SYNTHETIC_ATTENDANCE_PROFILES=1` on the local Next.js server. The Playwright
server already does this. The feature requires a loopback Supabase URL and
stays disabled on Vercel. When inactive, the roster hides review controls.

The [review evaluator](../app/attendance/review.ts) groups the private journal
by account within one session. The [score](../app/attendance/scoring.ts) counts
one shared profile (40), one qualifying rapid match (20), one stale code (10)
and one cluster of at least three distinct invalid submissions in a sliding
60 seconds (15). A subsequent successful check-in preserves the observations.
Network divergence is session context only. Each read recalculates both sides
of a match. The panel polls every four seconds while active and recomputes
on closure or expiry. While any check awaits synchronization, polling continues
after closure. The instructor sees **În așteptarea sincronizării** and a
provisional score from available evidence. Waiting adds no points. This state
is independent of limited checks and instructor deferral. Updated evidence
invalidates stale decisions. Reopening the panel recomputes from the journal.

The [private fixture table](../supabase/migrations/20261229140000_synthetic_review_inputs.sql)
accepts one row per session and student in local tests. The test updates
`awaiting_sync` and evidence together to simulate synchronization. There is
no direct client access to the table. Offline session synchronization remains pending under F-07.

Priority bands are 0–19, 20–49, 50–74 and 75–100. The total is capped at 100.
Browser and code observations contribute up to 85. A single predefined
synthetic D-050 or D-075 classification can bring the uncapped sum to 135.

| Supplied class | Points | Explanation |
|---|---:|---|
| `unavailable`, `inside`, `uncertainNear` | 0 | Unavailable, inside the lab area or uncertain at or below 100 m |
| `uncertainFar` | 20 | Uncertain estimate beyond 100 m |
| `uncertainCampus` | 20 | Beyond the lab radius with an accuracy area touching or crossing the campus boundary |
| `campusFar` | 20 | On campus beyond the lab radius |
| `outside` | 50 | Conclusively outside campus |

An omitted class contributes nothing. Optional location never changes check
completeness. The live check-in path does not request location permission or
process device coordinates. The [local migration](../supabase/migrations/20261230150000_synthetic_location.sql)
supports all seven classes, including `uncertainCampus`.

Only an assigned instructor may expand the [roster](../app/prezenta/[id]/review-details.tsx).
Use **De verificat** for unresolved scores of 20 or more and any explicitly
deferred case, even below 20. Other low scores remain available under **Toți**. A missing browser profile or insufficient submission
identity limits the evaluation without adding points. The attempt timeline
shows server times and outcomes. Session context has no individual attribution.

Submitting a decision locks the session and checks the current assignment and
evidence version. A stale decision returns 409. The private history keeps the
instructor, timestamp, outcome, snapshot, previous and resulting status, reason,
internal note and selected false positives. A deferral leaves the case open.
A dismissal keeps attendance unchanged. Only a new individual signal can reopen
a dismissed case. Its priority excludes all previously dismissed signals.
An explicit confirmation records absence and preserves any original check-in
time. The student sees the official reason. Internal notes, observations,
scores and false positive labels stay private.

The [unit suite](../tests/attendance-scoring.test.ts) tests the D-046 formula
with synthetic cases. Dismissals alone cannot establish the denominator.
The optional technical detail shows “Date indisponibile” until verified cases are available. No pilot rates have been measured. Q-004 still governs pilot eligibility,
permissions and retention. Do not use real records or notes.

## Local location walkthrough

**Synthetic only, 30 December 2026.** The app does not collect device location.
See [limitations and pilot approval](#location-limitations-and-pilot-approval)
for what remains before use with students.

Use the [local review setup](#local-review) with synthetic accounts only.
After opening attendance and before the student visits the scanner, prepare
one private fixture using the session and student IDs as query parameters.
The [Playwright helper](../tests/attendance.spec.ts) calls this query locally.

```sql
insert into private.synthetic_review_inputs (session_id, student_id, location_scenario)
values ($1, $2, 'boundary');
```

The [server](../app/attendance/server.ts) simulates a square campus extending
300 m from a fictional building in each cardinal direction. Readings use
10 m accuracy. These distances are test inputs only.

| Scenario | Metres north | Result with consent |
|---|---:|---|
| `failure` | Unavailable | `unavailable` |
| `lab` | 30 | `inside` |
| `near` | 95 | `uncertainNear` |
| `far` | 105 | `uncertainFar` |
| `campus` | 200 | `campusFar` |
| `boundary` | 305 | `uncertainCampus` |
| `remote` | 500 | `outside` |

The authenticated preparation request indicates availability without revealing
the scenario. On localhost or 127.0.0.1, the [scanner](../app/scaneaza/page.tsx)
offers an unchecked **Permite localizarea simulată pentru această sesiune**
option. No browser geolocation API is used. Either scan the QR code or enter
the six digits. The browser sends only an optional boolean for location.
The code submission does not wait for the preparation request.

On the first accepted check-in the server replaces the scenario with the
classification in the attendance transaction. Missing or declined consent
and simulated failure all produce `unavailable` with zero points. Without
a configured scenario no location contribution is created. Duplicate requests
cannot change the result. The instructor can inspect the classification
in the roster. Students see their attendance without technical evidence.

## Synthetic location classification

The [classifier](../app/attendance/location.ts) uses synthetic coordinates
and accuracy in metres. A null reading represents both refusal and technical
failure. Only a class is returned. The function neither logs nor stores inputs.

The server uses a fictional building at latitude 0 and longitude 0. The
classifier converts angles to radians and uses the Haversine formula with
a spherical Earth radius of 6,371,000 m. It combines the surface distance
with the initial bearing to get local east and north offsets. Tests supply a simple campus polygon in this
same metre grid, with the lab area inside it. The model approximates distances
on a campus scale. It does not validate real campus coverage or polygon topology.

1. Apply D-050 to the 100 m lab radius first. An estimate of 90 m with 10 m
   accuracy touches the boundary from inside and earns zero. At 110 m with
   the same accuracy it touches from outside and earns 20.
2. Only when the full accuracy area is beyond 100 m, compare the reading to
   the nearest point on each polygon edge. Touching or crossing an edge gives
   [D-075](agents/decisions/fraud-review.md#d-075--score-uncertain-campus-membership-beyond-the-lab-radius)
   and 20 points. For example, a reading 305 m north with 10 m accuracy is
   uncertain if the northern boundary runs east to west at 300 m.
3. Otherwise use ray casting to count crossings to the east. An odd count places the reading
   inside campus (20 points). An even count places it outside (50 points).

[Unit tests](../tests/attendance-location.test.ts) exercise geometry and scoring.
Each reading contributes at most one class, worth 0, 20 or 50 points.
The score guides review. Only the instructor can change attendance on the
basis of a suspicion.

## Location limitations and pilot approval

The [brief](../CONTEXT.md#original-p42-brief) describes location as optional
and subject to consent. We will keep the synthetic demonstration available
and proceed with the rest of the project while approval and site information
are pending. The simulation tests the decision rules and the review workflow.
It cannot establish how often students in a real classroom would be flagged.
The pilot false positive rate for location is **unmeasured**.

| Limitation | Consequence for the instructor |
|---|---|
| The 100 m radius measures horizontal proximity to one reference point. It ignores altitude, walls and room boundaries. | A device on another floor or in a nearby building may appear inside the lab area. |
| Reported accuracy is an estimate. Indoor readings may drift beyond the estimated area. | Even an `outside` result describes the supplied reading and the model. Check the student's presence before acting. |
| The calculation assumes one simple polygon enclosing the lab area. The demo uses a square. | Incorrect boundaries, a moved class or a campus with separate sites can produce misleading results. No real building or campus has been mapped or verified here. |
| A phone can be left with someone else or report a false position. | A reading cannot identify the person holding the phone or prove code sharing. The classifier does not compare the locations of two students. |
| A student can decline, or the device may fail to supply a reading. | Both cases appear as unavailable and add zero points. The instructor cannot infer the reason from the result. |

**If the necessary approvals and verified site information become available,**
we will resume work on real device location. The following steps remain open
under [Q-004](agents/OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect).

1. Record the instructor's and university's approvals and their scope. Confirm
   the permitted purpose, legal basis, student notice, voluntary choice,
   access, retention and deletion, including logs and backups. Approval for
   an attendance pilot alone does not authorize location collection.
2. Verify the scheduled building, its reference point and the campus boundary.
   Check the model against the actual site. Skip location for a meeting moved
   to an unapproved building under D-053.
3. Implement and test browser permission and a separate choice for each
   session. Keep attendance available if a reading fails or arrives late.
   Process coordinates and accuracy transiently. Verify that only the class
   survives and that deletion works before enabling collection.
4. Document the authorized pilot conditions and results. Report eligible
   legitimate cases and false positives separately from controlled exercises.
   If approvals or site data remain unavailable, keep live location disabled
   and report the missing evidence explicitly.

## Attempt journal

The [migration](../supabase/migrations/20261223120000_attendance_attempts.sql)
allows multiple attempts per student and session in `private.attendance_attempts`.
Each row has a UUID and a server timestamp (`received_at`). A generated student
role enforces the account type through a composite foreign key. Deleting the
session removes its attempts. A referenced student account cannot be deleted
while attempts remain. RLS is enabled and client roles have no direct access.

| Outcome | Code classification | Matched window |
|---|---|---|
| `accepted` | `current`, `previous` or `next` | Required |
| `stale_code` | `stale` | Required |
| `invalid_code` | `invalid` | NULL |
| `duplicate`, `session_closed`, `session_expired`, `rate_limited` | NULL | NULL |

Under [D-013](agents/DECISIONS.md#d-013--online-attendance-sessions-and-rotating-codes),
`matched_window` identifies the absolute ten-second generation. The handler
calculates N as the floor of server validation time in Unix seconds divided
by ten and stores N, N−1, N+1 or N−2 for current, previous, next or stale.
The timestamp comes from PostgreSQL after the session and student locks are
acquired. Accepted attempts use the same timestamp as the attendance record.
The database checks the combinations above. The journal stores neither codes nor secrets.

### Recording and limits

[D-047](agents/decisions/fraud-review.md#d-047--identify-each-student-submission-across-automatic-retries) uses a fresh UUID per scanner action in secure browser contexts. The server persists this field only for local synthetic review. Replaying a request body keeps the same
`attemptId`. Each evaluated request still consumes rate limit capacity. When
scoring invalid attempts, the earliest occurrence of each submission counts
once per student and session. Legacy requests without IDs still work. Unidentified
attempts cannot establish distinct submissions and add no repeated-failure points.

The handler records well-formed six-digit submissions only after verifying the
student account and enrollment in the session's group. Malformed input,
unauthorized requests and unknown sessions leave no journal entries.

An existing attendance record takes precedence over closure and rate limits.
The handler returns that record and records a duplicate without evaluating the
code. A closure earlier than expiry is classified as `session_closed`, including
later requests after the expiry time. An expired session or a closure stored at
expiry is classified as `session_expired`. Both return the existing closed-session
response.

The existing rate limit permits five code validations for each student/session
in a 60-second interval. Rejected code validations and an accepted check-in
are journaled individually. Within each limiter interval, at most one
`rate_limited` outcome is recorded. Duplicate, manual closure and expiry
outcomes are recorded at most once in a rolling 60-second interval per
student, session and outcome. The timeline therefore omits repeated requests
within these limits. Counts of those outcomes do not represent total traffic.

The journal insert uses the same transaction and student/session lock as the
attendance write and rate limiter. An error rolls back all transaction changes
and returns the existing 503 response. The student-facing success and rejection
responses retain their previous structure and status codes. The
[API integration tests](../tests/attendance.spec.ts) cover classifications,
concurrent retries and closure, bounded logging, unauthorized submissions and rollback.

The final #19 verification also preserves earlier journal and limiter rows
when either an accepted or a throttled request fails to write its attempt.
Retries of attendance recorded before the journal was introduced return the
original attendance and create only a duplicate outcome. Two enrolled
students in the same session have independent journal entries and rate
limits, and authenticated database clients cannot read the other student's
attempts. Tests use controlled PostgreSQL locks to check both possible orders
of concurrent check-in and session closure. All 63 local Playwright and
PostgreSQL tests and 41 Vitest cases passed with synthetic data.

The [database tests](../tests/attendance-attempts.spec.ts) verify these rules
and the separation from attendance under D-015. Even an accepted journal row
cannot create a check-in. Deleting attempts preserves academic records.
The timeline index on `(session_id, student_id, received_at)` also supports
removing attempts by session. The [retention deadline](#retention-and-deletion)
is 30 days after effective closure. The session index uses
`coalesce(closed_at, expires_at)` because the [handler](../app/attendance/server.ts)
caps manual closure at expiry and may leave an expired session unmarked.
Receipt time alone cannot determine when attempts become eligible for deletion.

## Browser pseudonyms

[Issue #21](https://github.com/AlexBarac7/CourseAttendance/issues/21) prepares
evidence for comparing accepted check-ins from distinct accounts within one
attendance session. [D-016](agents/decisions/fraud-review.md#d-016--limit-browser-pseudonyms-to-one-attendance-session)
limits use to synthetic data. Collection is off by default. The local
[Playwright server](../playwright.config.ts) enables it with
`SYNTHETIC_ATTENDANCE_PROFILES=1` and a loopback Supabase URL. Leave it off
for hosted instances and the pilot pending Q-004.

Opening the local [scanner](../app/scaneaza/page.tsx) starts a separate GET
to the session's check-in path. The server verifies enrollment and an active
session before issuing or reusing an account-independent cookie. Each path
gets 32 random bytes, with HttpOnly, SameSite=Strict and Secure over HTTPS.
The cookie expires at scheduled session expiry. Manual closure stops new
acceptances immediately. The cookie may remain until expiry because the
instructor cannot clear a student's browser remotely.

For an accepted POST, the [server](../app/attendance/browser.ts) computes
HMAC-SHA256 with the session secret over a browser-specific label, session ID
and cookie value. The [private journal](../supabase/migrations/20261226090000_attendance_browser_pseudonym.sql)
stores only the 32-byte digest in `browser_pseudonym`. Other outcomes have NULL.
No hardware attributes, browser settings, IP address or location enter this
calculation. The raw cookie stays out of the database and application logs.
Both QR and manual submission proceed without waiting for the cookie.
A blocked cookie, failed or unfinished GET, invalid value or direct POST
without a cookie leaves the field NULL and has no effect on attendance.

A shared profile can mean a borrowed phone. A different browser, private
context, cleared or edited cookie, or another device can hide a connection.
The cookie cannot authenticate a device or identify its operator.
The [browser signals](#browser-signals) use only the journal data described above.

Treat the digest linked to a student as personal data. Limit access to the
private journal and review purpose, legal basis, notice, cookie permissions
and deletion with the university before pilot use. The [30-day proposal](#retention-and-deletion)
applies to the journal after effective closure. Automatic deletion is pending.

## Network evidence

[Issue #23, stage A](https://github.com/AlexBarac7/CourseAttendance/issues/23)
implements [D-018](agents/decisions/fraud-review.md#d-018--pseudonymize-network-prefixes-and-ip-countries-for-synthetic-check-ins).
**No live network collection is enabled.** The [check-in handler](../app/attendance/server.ts)
never passes incoming request headers, query parameters or student-submitted
network fields into the [network module](../app/attendance/network.ts).
Only a server-created synthetic fixture can supply values today.

### What Vercel can provide

| Platform capability | Intended use and limits |
|---|---|
| [Public IP headers](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for) | Vercel documents `x-vercel-forwarded-for` alongside `x-forwarded-for` and `x-real-ip`. These can represent the same address. Agreement between them provides no independent corroboration. We model one address in `x-vercel-forwarded-for` and ignore alternate headers and ambiguous lists. |
| [IP country](https://vercel.com/docs/headers/request-headers#x-vercel-ip-country) | `x-vercel-ip-country` describes the country associated with the public IP. It allows a coarse equality comparison without a separate lookup service. It says nothing about the student's nationality or classroom attendance. |
| [Other location fields](https://vercel.com/docs/headers/request-headers#x-vercel-ip-city) | Vercel also documents region, city, postal code and approximate coordinates. Stage A ignores all of them. Vercel [notes variability in IP geolocation](https://vercel.com/changelog/requesters-public-ip-postal-code-now-available-in-vercel-functions). More fields would increase exposure without proving proximity. Device geolocation requires a separate consent process. |
| [Reverse proxies](https://vercel.com/docs/security/reverse-proxy) | An upstream proxy can hide the original address. Vercel describes overwriting externally supplied forwarding information and offers Verified Proxy options. Preserving original IP and geolocation can require Advanced configuration on Enterprise. We have no verified proxy configuration for this project. |
| [Runtime logs](https://vercel.com/docs/logs/runtime) | Platform request metadata, access and retention depend on the service and plan. Application-level minimization cannot guarantee deletion from platform logs, drains or backups. Review these separately before pilot use. |

A header name alone cannot establish who supplied it. A VPN or roaming gateway
may place the apparent exit in another country while the student is in class.
Students sharing campus NAT can appear at the same address. A phone switching
from Wi-Fi to mobile data, or using IPv6 instead of IPv4, can change prefix
in the same seat. Even a country difference and a prefix difference arise
from the same connection and can share the same error. Neither establishes
distance. A forwarded code used elsewhere in the same country may go undetected.

### Source verification by environment

| Environment | Current behavior | Evidence or remaining check |
|---|---|---|
| Local Next.js and Compose | Both columns default to NULL. No live source. | A local check with the fixture disabled confirmed that client headers and body fields could not activate collection. Compose has no fixture flag by default. |
| Local Playwright and the CI test configuration | [Playwright](../playwright.config.ts) sets `SYNTHETIC_ATTENDANCE_NETWORK=1` for its local app. The module also requires a loopback Supabase URL and an unset or empty `VERCEL` variable. | A fixed documentation address and a test country simulate header syntax. The [integration test](../tests/attendance.spec.ts) changes client inputs and verifies the server fixture wins. This tests the application boundary only. |
| Vercel Preview | Check-in leaves both columns NULL. | Owner-reported pass for baseline and control on [805fd78](https://github.com/AlexBarac7/CourseAttendance/commit/805fd78a91eaa644277e4644c5e779733278b9f6), 2026-12-26. |
| Vercel Production | Check-in leaves both columns NULL. | Owner-reported pass for baseline and control on [e3b107d](https://github.com/AlexBarac7/CourseAttendance/commit/e3b107d57ff9a09c4d70a8c70c3635d59a771f01), 2026-12-26. [Production workflow](https://github.com/AlexBarac7/CourseAttendance/actions/runs/52004186460) passed. |

#### Controlled source check for issue #23

The owner authorized a temporary, code-protected POST diagnostic on the
project's direct Vercel hosts. The Preview used its deployment URL. Production
uses the verified project alias with no configured domain redirect. The
repository has no external proxy rewrite for this route. The test did not
exercise a custom domain or an upstream proxy.

[PR #37](https://github.com/AlexBarac7/CourseAttendance/pull/37) isolated
the diagnostic from check-in. Each run checked for one valid IP, an assigned
country matching the owner's predetermined expectation, and successful
in-memory pseudonym generation. A second request included synthetic markers
in both headers. Passing required both markers to be absent and all baseline
checks to pass again. Responses contained only the environment and boolean
checks. The diagnostic used no attendance session, account privileges or
database writes. A production request without a diagnostic code returned
HTTP 403. The temporary route and page were removed from the application
after the owner reported both results. Platform logging remains separate.

The browser results apply to the tested connection and deployment paths.
They cannot establish precise device location or guarantee behavior on every
network. A local negative control detected absent platform headers and
unchanged test markers. [Unit tests](../tests/attendance-network.test.ts)
cover missing and ambiguous inputs. These checks do not authorize pilot use.

Before enabling a live source, resolve [Q-004](agents/OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect)
and obtain authorization for the verification itself. In each target environment,
document the actual route through any CDN or proxy. With controlled requests
from known test connections, check availability, single-address formatting,
country consistency and whether client-supplied values can override either
field. Include a missing-input case. Record only pass/fail results and the
deployment revision. Never echo headers to clients or write raw values to logs.
Keep the source disabled if provenance is uncertain. Repeat after routing changes.

### What the private journal retains

The [migration](../supabase/migrations/20261226190000_attendance_network_pseudonyms.sql)
adds two independently nullable 32-byte fields to accepted attempts. Historical
rows, failed attempts and duplicates need no values. A retry leaves the original
record unchanged. No raw address, prefix or country goes to PostgreSQL, the
check-in response or application logs through this feature.

1. For `network_pseudonym`, validate a single IPv4 or IPv6 address. Keep the
   first 24 or 64 bits respectively. Normalize mapped IPv4 addresses to IPv4
   and equivalent IPv6 spellings to the same prefix. Reject scoped addresses
   and address lists. These prefix lengths are synthetic grouping choices.
   They cannot identify an operator, a campus or a physical network reliably.
2. For `network_country_pseudonym`, uppercase two ASCII letters and check
   membership in the assigned ISO 3166-1 alpha-2 list. The code uses a snapshot
   of the 249 entries from the iso-codes 3166-1 dataset. Review it when
   assignments change. Invalid or missing fields independently produce NULL.
3. Compute HMAC-SHA256 with the session secret over a separate label
   (`network:` or `network-country:`), the session ID, a colon and the normalized
   value. The same value is comparable within that session. The account-linked
   result remains personal data. Someone with the session secret could enumerate
   the small country list. Restrict access to both secrets and journal rows.

The [unit tests](../tests/attendance-network.test.ts) exercise normalization,
session isolation and unavailable inputs. The [database tests](../tests/attendance-attempts.spec.ts)
check length and accepted-only constraints. The proposed [30-day retention
period](#retention-and-deletion) also covers these fields. Automated deletion
is pending.

## Network divergence

Under [D-019](agents/decisions/fraud-review.md#d-019--report-network-divergence-once-per-code-generation),
[`evaluateNetworkSignals`](../app/attendance/signals.ts) reads accepted attempts
with both 32-byte pseudonyms. It groups by `session_id` and `matched_window`.
A valid previous-window code can therefore match a current-window submission
received before rotation. Different sessions or matched generations stay separate.

One pair of **distinct accounts** must differ in **both** prefix and IP country.
A shared public address through NAT, different networks in the same country
or one account changing networks cannot trigger the observation alone.
Incomplete rows and retries contribute nothing to either count.

The result contains at most one `network_divergence` observation per group.
It reports the number of distinct eligible accounts and IP countries in the
whole group, plus an explanation and limitations in Romanian. It omits account
identifiers, country codes and network digests. It never writes attendance or
assigns points. The roster displays session context separately.

For example, 19 connections in one country and one through a foreign VPN
exit can generate a single observation if the prefixes also differ. No account
is singled out. The same result could reflect roaming, inaccurate IP mapping
or a forwarded code. Forwarding within one IP country goes undetected.
Neither the student's physical location nor code sharing can be established.

[Unit tests](../tests/attendance-signals.test.ts) cover these cases, several
qualifying pairs, independent generations and input order. The [PostgreSQL
test](../tests/attendance.spec.ts) accepts two check-ins with the same code,
then varies synthetic evidence in the isolated journal. It checks the shared
network, a different prefix in the same country and a different prefix and
country, and compares academic records before and after evaluation.

## Browser signals

For [issue #22](https://github.com/AlexBarac7/CourseAttendance/issues/22),
[`evaluateBrowserSignals`](../app/attendance/signals.ts) evaluates a snapshot
of synthetic journal rows under [D-017](agents/decisions/fraud-review.md#d-017--explain-shared-browser-profiles-and-rapid-check-ins-separately).
It selects the earliest accepted row per session and student, ignoring retries
and rejections. An absent or unusable pseudonym excludes that account from
comparison. The evaluator groups the remaining accounts by session and
pseudonym and orders each group by server time, breaking ties by journal ID.

- `shared_browser` reports the number of distinct accounts sharing a profile
  to each account in a group of at least two.
- `rapid_check_in` reports the smallest gap to another account in the group
  when it is between 0 and 1000 ms inclusive. Only adjacent times need to be
  checked. A missing or invalid time still permits a shared-profile observation.

For example, three accounts use one profile at 0, 800 and 20,000 ms. All
three receive one shared-profile observation. Only the first two receive a
rapid observation, each with a gap of 800 ms. At 1001 ms apart, a pair on
its own receives only the shared-profile observation.

Every observation explains a possible cause and a limitation in Romanian.
A borrowed phone can explain the match. Server timestamps include delays
from the network and database locks. They cannot establish how quickly
someone changed accounts. Neither observation establishes who was present.
The evaluator returns no browser identifiers and writes nothing. Re-evaluating
after another acceptance can therefore explain the earlier account as well.
The instructor view counts each contribution once. Pilot measurements remain pending.

The [unit tests](../tests/attendance-signals.test.ts) exercise exact time
boundaries, simultaneous arrivals in either order, multiple accounts, missing
inputs and isolation. The [borrowed browser test](../tests/attendance.spec.ts)
evaluates PostgreSQL rows after switching accounts and checks both academic
records before and after evaluation.

## Code age explanation

For [issue #20](https://github.com/AlexBarac7/CourseAttendance/issues/20),
[`explainStaleCode`](../app/attendance/signals.ts) reads one journal outcome.
Only `stale_code` produces an observation, possible causes and a limitation.
Each such attempt remains separate. No extra data is stored. The function
has no access to attendance writes. The roster counts this signal once per student and session.

The classifier gives valid matches priority when two generations share
the same digits. A retry of a successful check-in returns the existing
record. Neither case produces a code age observation.

The [timing tests](../tests/attendance-signals.test.ts) show why this is
advisory. With ten second windows, a code shown at second 20 and received
at 32 is accepted. A code shown at 29 and received at 41 is rejected as
two generations old. Both took 12 seconds. The observation cannot establish
whether someone forwarded a photo or whether the student was in the room.

## What each observation can tell the instructor

The [student interviews](../INTERVIEW.md#student-interviews) describe forwarding
a QR image, repeated scans, switching accounts and using a second phone or a
private window. The [instructor](../INTERVIEW.md#email-questions-and-answers)
asked for concrete reasons, times and repeated attempts.

| Observation | Minimum useful information | Limits and legitimate explanations |
|---|---|---|
| Code age | Session, account, server time, outcome and matched generation when known. Keep the entered code and session secret out of the journal. | A match at N−2 alone is rejected under D-013. Network delay or slow typing can explain it. Valid matches take priority in a collision. A forwarded image can arrive within the accepted interval. |
| Repeated attempts | Show the sequence of accepted, rejected, throttled and duplicate outcomes. | Typing errors and lost responses cause retries. The API can return an existing record without checking the submitted code again. A duplicate cannot establish a second successful scan. |
| Shared browser profile | Derive a session-specific pseudonym on the server from a random browser cookie. Compare distinct accounts within one attendance session. | A borrowed phone can produce a match. Private windows, clearing cookies, different browsers or a second phone can hide a connection. A profile cannot identify the person holding the phone. |
| Rapid confirmations | Compare server times for distinct accounts sharing a profile within one session, including the one-second boundary. | Server timing includes network and lock delays. Closely spaced requests do not establish how quickly someone switched accounts. Avoid counting the shared profile twice. |
| Network context | Use a trusted server source to derive a session-specific pseudonym of a network prefix. Compare attempts for the same session and code generation. Do not retain raw IP addresses or prefixes in the journal. | Campus Wi-Fi, mobile data, VPNs and hotspots can give neighbors different prefixes. NAT can give many people the same public address. Prefix equality cannot measure distance. A difference alone contributes zero. |
| Optional location | Apply [D-050](agents/decisions/fraud-review.md#d-050--score-uncertain-lab-distance-separately-from-outside-campus) with per-session consent. Retain only the classification. | Distinguish uncertain distance from the lab from conclusive outside-campus readings. Indoor readings can drift. The device location cannot identify who holds it. |

Pilot validation remains open under Q-004. Different prefix pseudonyms
cannot establish that networks are *markedly* different. Two campus classifications
cannot establish the distance between two devices either. For example, two
students just across the campus boundary from one another could have opposite
classifications. The synthetic rule does not measure distance or authorize pilot collection.

## Review and access

For the assigned instructor's review flow, follow [D-015](agents/decisions/fraud-review.md#d-015--explain-advisory-scores-in-expandable-instructor-roster-rows), [D-021](agents/decisions/fraud-review.md#d-021--restrict-fraud-review-to-assigned-instructors-and-explain-decisions-to-students) and [D-026](agents/decisions/fraud-review.md#d-026--keep-scoring-settings-fixed-for-instructors-and-explain-priority).
The [roster design](design/README.md#instructor-review-roster) covers layout, filters, badges and availability messages for #26. Pilot permissions and numerical calibration remain open in [Q-004](agents/OPEN-QUESTIONS.md#q-004--which-fraud-signals-and-data-can-the-pilot-collect).

[D-043](agents/decisions/fraud-review.md#d-043--sum-eligible-contributions-and-explain-score-capping) governs aggregation. With all five eligible contributions, the expanded row can explain the cap as follows.

> Cele cinci observații însumează 135 de puncte (40 + 20 + 10 + 15 + 50). Scorul maxim este 100, deci scorul afișat este 100/100. Prioritatea de verificare este foarte ridicată.

Individual history distinguishes current limited information and pending sync
from what the instructor saw when deciding. Older snapshots show only recorded
flags. Limited information alone does not make a meeting a flagged case.

See [individual history](ATTENDANCE.md#instructor-access-to-individual-history)
for cross-session lookup by assigned instructors. Earlier cases never add
points to a later session. History uses existing records and does not extend
retention or authorize pilot collection.

## Instructor review acceptance

Local verification for [#26](https://github.com/AlexBarac7/CourseAttendance/issues/26)
on 29 December 2026 used synthetic fixtures and the [attendance tests](../tests/attendance.spec.ts).
The production build passed 93 Playwright and PostgreSQL cases. The unit suite
passed 121 cases. Repeat the review checks as follows.

1. **Access and privacy.** Use two courses and different assigned instructors.
   Test roster reads and decision writes across courses and after revocation.
   Verify that viewing details leaves attendance and history unchanged. Check
   student responses and the projection for internal notes, reasons for dismissal,
   scores and identifiers. Only the official absence reason belongs in the student view.
2. **Decision form.** Switch between dismissal and confirmation before saving.
   Verify that a private dismissal reason cannot carry over to the official reason.
   Check required reasons, optional notes, per-signal selection and stale submissions.
   Verify attendance and history after deferral, dismissal, confirmation and reopening.
3. **Explanations.** Compare failed attempts before and after a successful check-in.
   Verify that the summary describes the actual order. Check counted and excluded
   points, the cap, priority range, unavailable rates and separate session context.
4. **Roster.** Exercise overlapping filters and counts before and after closure,
   including late arrivals, unresolved late additions and deferred reviews.
   Verify complete, limited, waiting and inactive states against the server.
   Check keyboard navigation, independent expansion and readability on mobile
   and desktop. The browser test substitutes an inactive roster response.
   A separate server on port 3102 verifies that disabled checks omit review data
   and reject decisions against the same local database.

5. **Follow-up.** Defer a 10-point case and verify that it remains pending.
   Compare the saved availability with the current state after synchronization.
   On a phone, find a name without entering diacritics, clear the search and
   check descending priority. Save a decision and open the next case. Verify
   keyboard focus and the remaining count.

The [panel](../app/prezenta/[id]/review-details.tsx) clears the reason when
switching between confirmation and dismissal. Timings and technical observations
are available in the optional disclosure. If a [server check](../app/attendance/server.ts)
returns 403, the panel clears the roster and points back to the timetable.
An active panel detects revocation on its next refresh. A closed panel with
no pending synchronization checks access again on the next request.
The instructor walkthrough for [X-02](REQUIREMENTS.md) and pilot permissions
remain pending. See the [issue 27 concurrency and load results](ATTENDANCE.md#issue-27-concurrency-and-load).

## Issue 27 concurrent scoring

The [integration tests](../tests/attendance.spec.ts) replayed one invalid
submission three times concurrently. The score stayed at zero. Two more
distinct invalid submissions within 60 seconds contributed 15 points once.
Two accounts using one synthetic browser profile earned 40 points each
when scans were more than one second apart and 60 each within a second.
The independent account stayed at zero. Five requests produced three
accepted scans and two duplicates. Closing preserved all three attendance
records and both final reads returned identical scores.

The manual closure tests forced both lock orders. A scan that acquired
the session lock first was saved. Closure first returned HTTP 410 for
the waiting scan. The expiry test held a second student's request until
the database deadline passed. The final roster waited for that transaction.
The journal recorded expiry, no second attendance record appeared and the
first student's manual correction and scan time survived recomputation.

### Instructor message templates

These Romanian examples illustrate [D-027](agents/decisions/fraud-review.md#d-027--generate-accessible-review-explanations-from-predefined-templates) for instructor review. Use the actual count, elapsed time or confirmation time only when known, with appropriate Romanian grammar. Omit unsupported details. The first example illustrates two accounts. Do not infer the number of people or physical devices from account counts.

| Heading | Observation | Possible explanation and suggested check |
|---|---|---|
| Posibil dispozitiv folosit în comun | Două conturi au înregistrat prezența în această sesiune. Este posibil ca studenții să fi folosit același dispozitiv. | Un student ar fi putut împrumuta telefonul unui coleg. Verificați dacă ambii sunt în sală. |
| Prezențe înregistrate aproape simultan | Aplicația a primit două confirmări la {interval} una de alta, posibil de pe același dispozitiv. | Cererile pot ajunge aproape simultan chiar dacă au fost trimise la momente diferite. Verificați prezența celor implicați. |
| Cod de prezență expirat | La {ora}, aplicația a respins un cod care expirase. | Introducerea codului sau transmiterea lui ar fi putut dura mai mult. Consultați încercările ulterioare. |
| Mai multe încercări nereușite | Aplicația a înregistrat {număr} încercări nereușite în {interval}. | Codul proiectat ar fi putut fi greu de citit. Verificați dacă studentul a avut dificultăți la introducerea lui. |
| Conexiuni la internet din zone diferite | Pentru același cod, conexiunile au fost asociate unor țări diferite. | O conexiune în roaming poate explica diferența. Datele despre conexiune nu arată unde se aflau studenții. |
| Posibilă prezență din afara zonei laboratorului | Distanța estimată depășește 100 m, dar localizarea este prea imprecisă pentru a confirma că dispozitivul se află în afara zonei. | Studentul ar putea fi în clădire. Verificați dacă este în sală. |
| Posibilă prezență din afara zonei laboratorului | Localizarea indică un dispozitiv în campus, la peste 100 m de centrul zonei laboratorului. | Localizarea poate fi imprecisă. Verificați dacă studentul este în sală. |
| Posibilă prezență din afara campusului | La {ora}, dispozitivul părea să se afle în afara campusului. | Localizarea poate fi imprecisă. Verificați dacă studentul este în sală. |
| Prezențe înregistrate din zone îndepărtate | Pentru același cod, dispozitivele par să fi fost în zone îndepărtate una de alta. | Estimările de locație pot fi imprecise. Verificați prezența participanților implicați. |

For a failed attempt followed by a known successful code submission, replace any suggestion to check later attempts with “Studentul și-a confirmat ulterior prezența cu un cod valid, la {ora}.” If the available history establishes no later success so far, use “Până la {ora}, nu apare o confirmare ulterioară cu un cod valid.” Omit the outcome when unknown.

For shared and rapid check-ins, present one explanation about the possible shared device and one suggested check. Keep the two observations distinguishable in the breakdown. If the instructor confirms both students were present after one borrowed a phone, the shared-device alert is a false positive. Both check-ins remain valid.

Show the network message once at session level under D-019. Use the outside-campus message only for a conclusive outside-campus classification under D-050. Use the repeated-failure template only for [D-040](agents/decisions/fraud-review.md#d-040--assign-15-points-for-repeated-invalid-code-attempts). Keep the [session-level geographic observation](agents/decisions/fraud-review.md#d-042--report-geographic-divergence-as-session-context-only) inactive pending the comparison method and permissions in Q-004. Connection differences or campus classifications alone cannot establish distance.

## Instructor walkthrough

For [D-044](agents/decisions/fraud-review.md#d-044--confirm-false-positives-per-signal-when-dismissing-a-suspicion), test a dismissal with two individual signals. Verify both start selected, deselect one, then confirm with the required reason. Check that only the selected signal is recorded as a false positive and attendance stays unchanged.

The owner wants the instructor to try a working example before settling the
pilot settings. Use a local session with synthetic accounts and no real device,
network or location data. Ask the instructor to take attendance as usual and
decide which rows, if any, need a closer look.

| Demo case | What to observe |
|---|---|
| An ordinary check-in followed by a retry from a second tab | Can the instructor confirm one presence without opening the details? |
| A code two windows old followed by a valid submission | Can the instructor distinguish the rejected attempt from the saved attendance and recognize a possible delay? |
| Two students sharing a phone after a battery failure | Can the instructor see the timing, verify both students are present and record a false positive without changing attendance? |

Ask what took too long, which details helped and what was missing. Record actual
feedback separately from these scenarios. Synthetic cases cannot establish pilot
false-positive rates or authorize collection of student data.

## Retention and deletion

| Data | Owner's preferred lifetime | Limit or follow-up |
|---|---|---|
| Technical attempts, browser and network pseudonyms, location results and individual signal evidence | Automatically delete 30 days after the attendance session closes. | Reviews after deletion cannot reconstruct the technical timeline. Derive the deadline from effective closure, including automatic expiry when the stored closing time is still empty. |
| Review decision and necessary justification | Keep until the end of the semester, subject to institutional confirmation. | A later appeal may need a record. Confirm the semester cutoff and applicable rules. Avoid copying technical identifiers or private explanations into notes. |
| Academic attendance records | Follow the university's academic retention policy. | The period is still unknown. Deleting technical evidence must preserve attendance and its academic history. |
| Anonymous pilot statistics | Keep for project evaluation. | Small groups or rare combinations can reveal individuals. Combine or omit identifying breakdowns before reporting. |

Thirty days gives the instructor time to clarify a case at a later lab. It also
keeps linkable data available throughout that period. Treat account-linked
pseudonyms as personal data. The period is a project choice subject to review
under the [GDPR, especially Articles 4 and 5](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/).

Before the pilot, confirm the permitted purposes, legal basis, participant notice,
optional consent process, browser cookie lifetime, trusted network source, prefix
sizes, campus boundary and accuracy criteria. Check deletion in logs, backups and
restored copies separately. The existing [rate-limit counters and session secrets](ATTENDANCE.md#integrity-and-timing)
have their own lifecycle. The proposed journal policy does not remove them.

## False positive rates

Apply [D-046](agents/decisions/fraud-review.md#d-046--calculate-false-positive-rates-per-signal) to each signal. Verify legitimacy independently with the instructor, including cases without alerts. The dismissal records from D-044 alone cannot establish the denominator. Use the same unit for both counts. Keep session observations separate from individual cases under D-019 and D-042.

### Proposed false-positive measurement

Confirm the following eligibility definitions with the instructor before the pilot. Only the signal-specific definitions remain provisional here.

| Signal | Proposed eligible legitimate cases |
|---|---|
| N−2 match | Attempts for which the code was actually evaluated, including legitimate rejected attempts. |
| Repeated failures | Evaluated submissions with sufficient history to apply D-040. Exclude duplicates and automatic retries. Exclude legacy rows without a submission ID. |
| Shared profile | First accepted check-ins per account in a session with a usable browser pseudonym and another account available for comparison. |
| Rapid confirmations | The shared-profile comparison population with usable server times for both accounts. Include intervals longer than one second. |
| Network divergence | One observation covers a generation. Confirm the eligible groups and review criteria under Q-004 before measurement. Never count each account in the group as flagged. |
| Location differences | Groups using the same code in a session with usable location inputs. Confirm the comparison rule and group boundaries under Q-004 before measurement. |
| Outside campus | Voluntary readings precise enough to classify as inside or outside. |

Report excluded cases alongside the counts. No measured rates are available yet. Follow [D-045](agents/decisions/fraud-review.md#d-045--show-pilot-false-positive-rates-in-optional-signal-details) when reporting pilot results.
