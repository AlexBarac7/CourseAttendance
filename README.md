# CourseAttendance

Project II · P42 · Class Attendance with Rotating Codes and Fraud Detection

Instructors can open an attendance session and project a rotating QR code.
Students check in through the PWA, and instructors review fraud signals and
their explanations. The project includes absence excuses, attendance reports,
a history of manual corrections, and offline session startup for instructors
with synchronization when connectivity returns.

## Status

The Next.js app includes a public home page, demo sign-in through Supabase Auth,
a PostgreSQL health endpoint, and role-based course scheduling APIs. The
university identity provider and pilot rules remain open.

- [Context and terminology](CONTEXT.md)
- [Requirements and evidence](docs/REQUIREMENTS.md)
- [Deployment and HTTPS verification](docs/DEPLOY.md)
- [Open questions](docs/agents/OPEN-QUESTIONS.md)
- [Graffino workflow](docs/agents/README.md)

## Local development

Use Node.js 22, npm, and a running Docker Engine. From the repository root,
install the pinned dependencies and start Supabase and Next.js.

```sh
npm ci
npx supabase start --exclude realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
npx supabase migration up
```

This starts the local database, Auth, Storage, API gateway, and email test
service. Run `npx supabase start` after stopping the local stack if you also
need optional tools such as Supabase Studio.

Run `npx supabase status` in a private terminal. Export `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY` and `DATABASE_URL` using the local project URL,
publishable key and database URL, then run `npm run dev`. Open
[http://localhost:3000](http://localhost:3000). Create a synthetic demo user
with local Studio or the Supabase Auth Admin API to try the login form.
Run `npx supabase stop` when you no longer need the local services.

## Checks

```sh
npm run lint
npm run build
python3 docs/agents/tools/ledger-lint.py
npx playwright install chromium
node scripts/test-local.mjs
```

The browser checks use the running Supabase stack and temporary Next.js
servers on ports 3100 and 3101. They create and remove synthetic Auth users
and course records.
Linux hosts missing Chromium libraries can use
`npx playwright install --with-deps chromium`.
