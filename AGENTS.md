# AGENTS.md — CourseAttendance

<!-- graffino-agentic:begin v1 -->
## How we work here

**Before any work:** `git fetch --all --prune`, then `git pull --ff-only`. Stop on a
non-fast-forward or on uncommitted changes you did not make.

**Always load** (indexes; open the entry, or its topic file, before you rely on it):
`docs/agents/DECISIONS.md`, `docs/agents/PATTERNS.md`,
`docs/agents/CONTRACTS.md`, `docs/agents/OPEN-QUESTIONS.md`, `CONTEXT.md`.

**Load on demand:**

| When | Load |
|---|---|
| You rely on an entry | the entry, or its topic file under `docs/agents/<kind>/` |
| Structural work | `docs/agents/ARCHITECTURE.md` |
| Old code or a past decision needs explaining | `docs/agents/DECISIONS-SUPERSEDED.md`, `PATTERNS-SUPERSEDED.md` (never obeyed) |

**Flow:** a change to more than a few lines, or one with a design choice, starts with
`/plan`. The approved plan runs with `/build`. Small fixes go straight to build, with
tests first where tests exist.

### The gate
Ask yourself: **does this change something already approved?**
- **Do, then report:** add a `candidate` pattern; add or answer an open question
  (only with an answer the user gave); write a `Proposed answer` the evidence
  supports (the question stays `investigating` until the user confirms it); fix a
  typo, link or moved path; code that follows the approved entries.
- **Propose and wait:** change, supersede or delete an `approved` pattern or
  decision; promote `candidate → approved`; add a decision; code that contradicts an
  entry. Use this shape, then stop:

```text
PROPOSAL: <add-decision | change | supersede | promote | delete>
- Existing: <ID and what it says, or "none">
- Proposed: <the new rule>
- Why now: <what changed>
- Impact: <files that follow the old rule>
- If approved: <old ID> → superseded-by <new ID> (kept, not deleted)
```
Before you propose, check `docs/agents/REJECTED.md`: never re-propose a rejected item
without new evidence. A rejected proposal is added there with the reason.

### Hard rules
- Build only from `approved` entries. Unanswered means out of scope: record a Q-,
  never invent a value, a requirement or a behaviour.
- Add nothing nobody asked for. Note it as a suggestion instead.
- Build the smallest change that meets the approved criteria, reusing existing code.
  A new abstraction, dependency, configuration option, extension point or broad
  refactor needs a concrete reason today. Never at the cost of tests or error handling.
- Tests first where the repo has tests. Never change what an existing test asserts
  to make code pass; an assertion you think is wrong goes to the user.
- Never write a secret, token, password or personal data into a file, commit or log.
- Never push, tag, release, or deploy without the user's go for that action.
- When you cite past work, label the intent: **replicate** (only for an `approved`
  pattern) or **for awareness only**. History is not a template.
- The code wins over any document. When they disagree, say so and fix the document.
- Report honestly: a failed check is reported with its output; a skipped step is
  named with its reason.

### Ledger rules
- IDs are one sequence per kind in this repo: `D-`, `PATTERN-`, `C-`, `Q-`. Never renumber.
- A provided contract (C-) lives here only; consumers link to it. Changing one is a
  PROPOSAL, and the plan names the consumer files too.
- Superseded entries stay (`status: superseded-by <ID>`) so old code stays explainable.
  Their index lines live in `DECISIONS-SUPERSEDED.md` / `PATTERNS-SUPERSEDED.md`, not
  in the always-loaded indexes; the lint (`--fix`) moves them.
- After any ledger change: `python3 docs/agents/tools/ledger-lint.py --fix` (next free
  ID: `--next D`). It must pass.
- **Confirmed:** when the user confirms an entry in a plan, set `- **Confirmed:** <date>`
  on it. Any edit to an entry removes its Confirmed line.
- A new reusable practice becomes a `candidate` pattern in the same session.
- A settled constraint becomes a decision PROPOSAL in the same session.
<!-- graffino-agentic:end -->

## 1. What this repo is

CourseAttendance is Project II, P42, a university attendance system for courses
and labs. Read the brief in README.md and trace each requirement in
docs/REQUIREMENTS.md.

## 2. Checks

```bash
npm run lint
npm run build
python3 docs/agents/tools/ledger-lint.py
```

The approved stack is Next.js on Vercel with managed Supabase and Docker for
development and CI. See D-001, D-002, and D-012 in [Decisions](docs/agents/DECISIONS.md).

## 3. Layout

- `app/` contains the Next.js App Router application.
- `supabase/` contains the local Supabase CLI configuration.
- `compose.yaml` and `docker/` provide the evaluator's local quickstart.
- `.claude/skills/` and `.claude/agents/` contain the Graffino v1 workflows.
- `.agents/skills/` exposes the same workflows to Codex.
- `docs/agents/` contains the knowledge ledger and its checker.
- `CONTEXT.md` records domain vocabulary and boundaries.
- `docs/REQUIREMENTS.md` tracks the brief and evidence.

## 4. Project rules

- Use the base Graffino setup. Write project files in English. Use Romanian in conversations with the project owner.
- Record instructor and student input from actual interviews. The project owner
  writes INTERVIEW.md, AI_LOG.md and RESPONSE.md.
- Use only authorized pilot data. Keep identifiable attendance records and
  supporting documents out of Git and out of shared demo accounts.
- Ground attendance policy, export format and pilot dates in confirmed evidence.
  Record unanswered questions in the ledger.
- Document and test check-in integrity, manual changes, offline synchronization
  and fraud signals. A signal is advisory and the instructor makes the decision.

### Using the imported skills

- Use `/scope` when the product scope or the next slice needs definition. Use
  `/architect` when the approach needs a design decision. Reuse any existing scope
  and spec in `/plan`. Start directly with `/plan` when the change is clear.
- If planning exposes a scope or design gap, pause the relevant part and suggest
  `/scope` or `/architect`, then resume planning once the gap is resolved.
- Hand off to `/plan` and use `/build` after the owner approves the plan. Apply the
  ledger gate to decisions in specs. Scope tiers can add verification beyond the
  project checks. The approval, tests and verification rules above apply at every tier.

## 5. Release

The default branch is `main`. Work on branches and verify GitHub Actions before
merge. Commits, merges, pushes, tags, releases and deployments require the
project owner's authorization.

## 6. Definition of done

- Ledger lint passes and the requirements matrix reflects available evidence.
- Every completed product change has applicable tests and verification.
- Mark live and pilot evidence only after collecting it.
