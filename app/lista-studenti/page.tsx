import Link from "next/link";
import type { Metadata } from "next";
import { RosterImport } from "./roster-import";
import styles from "../orar/schedule.module.css";

export const metadata: Metadata = { title: "Lista studenților | CourseAttendance" };

export default function RosterPage() {
  return (
    <main className={styles.page} lang="ro">
      <div className={styles.container}>
        <Link href="/account" className={styles.back}>← Înapoi la cont</Link>
        <h1>Lista studenților</h1>
        <RosterImport />
      </div>
    </main>
  );
}
