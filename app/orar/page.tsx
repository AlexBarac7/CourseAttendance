import { cookies } from "next/headers";
import { createAuthClient } from "../auth/server";
import Link from "next/link";
import type { Metadata } from "next";
import { Schedule } from "./schedule";
import styles from "./schedule.module.css";

export const metadata: Metadata = { title: "Orar | CourseAttendance" };

export default async function SchedulePage() {
  const store = await cookies();
  const client = createAuthClient({ getAll: () => store.getAll() });
  const result = await client?.from("account_roles").select("role").maybeSingle();
  return (
    <main className={styles.page} lang="ro">
      <div className={styles.container}>
        <Link href="/account" className={styles.back}>← Înapoi la cont</Link>
        <h1>Orar</h1>
        <Schedule student={result?.data?.role === "student"} />
      </div>
    </main>
  );
}
