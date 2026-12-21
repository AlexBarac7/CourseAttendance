import { CircleCheck, CircleDashed, Clock3 } from "lucide-react";
import styles from "./ui.module.css";

export function AttendanceStatus({ status, children }: {
  status: "present" | "late" | null; children: React.ReactNode;
}) {
  const Icon = status === "present" ? CircleCheck : status === "late" ? Clock3 : CircleDashed;
  return <strong className={styles.badge} data-status={status}><Icon size={16} aria-hidden />{children}</strong>;
}
