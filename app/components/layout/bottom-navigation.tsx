import Link from "next/link";
import { CalendarDays, CircleUserRound, FileCheck, ScanQrCode } from "lucide-react";
import type { Navigation } from "./sidebar";
import styles from "./layout.module.css";

export function BottomNavigation({ current }: Navigation) {
  return (
    <nav className={styles.bottom} aria-label="Navigare principală">
      <Link aria-current={current === "schedule" ? "page" : undefined} href="/orar"><CalendarDays />Orar</Link>
      <Link aria-current={current === "scan" ? "page" : undefined} href="/orar#sesiuni-active"><ScanQrCode />Scanare</Link>
      <Link aria-current={current === "excuses" ? "page" : undefined} href="/motivari"><FileCheck />Motivări</Link>
      <Link aria-current={current === "account" ? "page" : undefined} href="/account"><CircleUserRound />Cont</Link>
    </nav>
  );
}
