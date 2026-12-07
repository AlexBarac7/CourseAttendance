# Patterns — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · Verify database health with a bounded query · candidate

## PATTERN-001 · Verify database health with a bounded query
- **Status:** candidate
- **When:** A public health endpoint must report PostgreSQL availability.
- **How:** Run a lightweight query against the configured database with a bounded wait. Prevent caching and return a generic failure status when the query fails.
- **Why:** The check measures database connectivity on each request and keeps connection details private.
- **Example:** [Health handler](../../app/api/health/route.ts) and [Playwright checks](../../tests/demo.spec.ts).
