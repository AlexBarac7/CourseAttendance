# CourseAttendance

Project II · P42 · Class Attendance with Rotating Codes and Fraud Detection

Instructors can open an attendance session and project a rotating QR code.
Students check in through the PWA, and instructors review fraud signals and
their explanations. The project includes absence excuses, attendance reports,
a history of manual corrections, and offline session startup for instructors
with synchronization when connectivity returns.

## Status

The repository contains a minimal Next.js application, a local Supabase
configuration, and the Graffino v1 workflows. GitHub Actions checks the ledger.
The university identity provider and pilot rules remain open.

- [Context and terminology](CONTEXT.md)
- [Requirements and evidence](docs/REQUIREMENTS.md)
- [Open questions](docs/agents/OPEN-QUESTIONS.md)
- [Graffino workflow](docs/agents/README.md)

## Local development

Use Node.js 22, npm, and a running Docker Engine. From the repository root,
install the pinned dependencies and start Supabase and Next.js.

```sh
npm ci
npx supabase start --exclude realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
npm run dev
```

This starts the local database, Auth, Storage, API gateway, and email test
service. Run `npx supabase start` after stopping the local stack if you also
need optional tools such as Supabase Studio.

Open [http://localhost:3000](http://localhost:3000) to see the starter page.
Run `npx supabase stop` when you no longer need the local services.

## Checks

```sh
npm run lint
npm run build
python3 docs/agents/tools/ledger-lint.py
```
