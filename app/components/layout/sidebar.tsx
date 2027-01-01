import Link from "next/link";
import { ChartNoAxesColumn, CalendarDays, CircleUserRound, FileCheck, GraduationCap, UsersRound } from "lucide-react";
import styles from "./layout.module.css";

export function Brand({ stacked = false }: { stacked?: boolean }) {
  return (
    <span className={styles.brand} data-stacked={stacked}>
      <GraduationCap aria-hidden size={stacked ? 36 : 28} />
      <span>ePrezent</span>
    </span>
  );
}

export type Navigation = { role?: string; current: "account" | "schedule" | "roster" | "reports" | "scan" | "session" | "excuses" };

export function Sidebar({ role, current }: Navigation) {
  return (
    <div className={styles.sidebar}>
      <Brand />
      <nav aria-label="Navigare principală">
        <Link href="/orar" aria-current={current === "schedule" ? "page" : undefined}>
          <CalendarDays size={20} /> Orar
        </Link>
        {role === "instructor" && (
          <Link href="/lista-studenti" aria-current={current === "roster" ? "page" : undefined}>
            <UsersRound size={20} /> Lista studenților
          </Link>
        )}
        {role === "instructor" && (
          <Link href="/rapoarte" aria-current={current === "reports" ? "page" : undefined}>
            <ChartNoAxesColumn size={20} /> Rapoarte
          </Link>
        )}
        {(role === "student" || role === "instructor") && (
          <Link href="/motivari" aria-current={current === "excuses" ? "page" : undefined}><FileCheck size={20} /> Motivări</Link>
        )}
        <Link href="/account" aria-current={current === "account" ? "page" : undefined}>
          <CircleUserRound size={20} /> Cont
        </Link>
      </nav>
    </div>
  );
}
