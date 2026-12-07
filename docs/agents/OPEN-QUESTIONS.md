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
- Q-003 · Which attendance rules, approvals and export format apply to the real course?
- Q-004 · Which fraud signals and data can the pilot collect?
- Q-005 · What should student check-in do while the instructor is offline?
- Q-006 · Which university identity provider can the pilot use?

---

## Q-001 · Which course, instructor and three meetings will be used for the pilot?
- **Status:** open
- **Blocks:** Instructor agreement, pilot dates, participant numbers and interviews.
- **Who answers:** Project owner and instructor

## Q-002 · Which stack and production hosting will the project use?
- **Status:** answered
- **Answered:** 2026-12-07 by the project owner.
- **Answer:** One Next.js application with React, TypeScript, and a Node.js API on Vercel. Managed Supabase provides PostgreSQL, Auth, and private Storage. Docker Engine and the Supabase CLI support development, with Docker and real PostgreSQL in GitHub Actions. See D-001, D-002, and D-003 in [Decisions](DECISIONS.md).
- **Follow-up:** The university sign-in part of the original question moved to Q-006.

## Q-003 · Which attendance rules, approvals and export format apply to the real course?
- **Status:** open
- **Blocks:** Late classification, excused absences, exam eligibility and report acceptance.
- **Who answers:** Instructor and secretariat

## Q-004 · Which fraud signals and data can the pilot collect?
- **Status:** open
- **Blocks:** Rotation settings, threshold validation, device fingerprinting, optional geolocation and the false-positive measurement plan.
- **Who answers:** Project owner and instructor, informed by student interviews

## Q-005 · What should student check-in do while the instructor is offline?
- **Status:** open
- **Blocks:** Offline session start, synchronization and conflict handling.
- **Who answers:** Project owner and instructor

## Q-006 · Which university identity provider can the pilot use?
- **Status:** open
- **Blocks:** Configuring and verifying university sign-in for the pilot.
- **Who answers:** Project owner and university contact.
- **Context:** Supabase Auth is approved in D-002. The university provider, integration permissions, and approval remain to be confirmed.
