# CourseAttendance

Project II · P42 · Class Attendance with Rotating Codes and Fraud Detection

Instructors can open an attendance session and project a rotating QR code.
Students check in through the PWA, and instructors review fraud signals and
their explanations. The project includes absence excuses, attendance reports,
a history of manual corrections, and offline session startup for instructors
with synchronization when connectivity returns.

## Status

The repository contains the Graffino v1 workflows and a CI check for the ledger.
The approved stack is Next.js on Vercel, managed Supabase, and Docker for local
development and CI. The university identity provider and pilot rules remain open.

- [Context and terminology](CONTEXT.md)
- [Requirements and evidence](docs/REQUIREMENTS.md)
- [Open questions](docs/agents/OPEN-QUESTIONS.md)
- [Graffino workflow](docs/agents/README.md)

```sh
python3 docs/agents/tools/ledger-lint.py
```
