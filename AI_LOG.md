# AI Log · CourseAttendance

## 2026-12-07 · CourseAttendance stack selection

*Codex draft for the project owner to review and rewrite for submission.*

Tool used: Codex, with free-form prompts and local Supabase, PostgreSQL, Vercel CLI, and Docker Compose skills consulted.

What I asked for (briefly): Re-read the project requirements, recommend a stack based on Vercel, Supabase, PostgreSQL, and Docker, and explain how the frontend, backend, and services fit together.

What I received: A proposal for a single Next.js and TypeScript application with React and a Node.js API on Vercel, managed PostgreSQL, Auth, and private Storage on Supabase, and Docker for local development and CI. The proposal covered evaluator access, shared rate limits, secure sessions, automated migrations, and tests on real PostgreSQL.

What I did with it: I asked for a clearer breakdown of frontend and backend, then for a mapping from the project requirements to each technology. I approved the integrated stack and asked Codex to record the decision and the answered stack question. The university identity provider and student behavior during an instructor outage remain open.

## 2026-12-07 · Local Next.js and Supabase setup

*Codex draft for the project owner to review and rewrite for submission.*

Tool used: Codex, with the project plan, build, and check workflows and the Supabase skills.

What I asked for (briefly): Set up the approved Next.js and Supabase stack locally, verify it in WSL, and identify what remained before deployment.

What I received: A minimal Next.js App Router application with TypeScript and a pinned Supabase CLI. Docker ran PostgreSQL, Auth, and Storage. Lint, TypeScript, the build, and ledger lint passed. The starter page returned HTTP 200, and a read-only query returned 1 from local PostgreSQL. The deployment check found that the login and health endpoints were still missing.

What I did with it: I started Docker Desktop and confirmed the engine responded. I approved the local setup plan, asked how the Next.js frontend and API fit together, and chose to commit the verified setup before adding the database connection, login, and health check.
