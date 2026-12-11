import Link from "next/link";
import type { Metadata } from "next";
import { Schedule } from "./schedule";
import styles from "./schedule.module.css";

export const metadata: Metadata = { title: "Orar | CourseAttendance" };

export default function SchedulePage() {
  return (
    <main className={styles.page} lang="ro">
      <div className={styles.container}>
        <Link href="/account" className={styles.back}>← Înapoi la cont</Link>
        <h1>Orar</h1>
        <Schedule />
      </div>
    </main>
  );
}
