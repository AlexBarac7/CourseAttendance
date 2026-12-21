import { CircleUserRound } from "lucide-react";
import { Dialog } from "../ui/dialog";
import { Brand, Sidebar, type Navigation } from "./sidebar";
import styles from "./layout.module.css";

export function Header(props: Navigation) {
  const { role } = props;
  return (
    <header className={styles.header}>
      <div className={styles.mobile}>
        {role !== "student" && <Dialog label="Meniu"><Sidebar {...props} /></Dialog>}
        <Brand />
      </div>
      <strong>Portal Universitar</strong>
      {(role === "student" || role === "instructor") && (
        <span className={styles.role}><CircleUserRound size={19} />{role === "student" ? "Student" : "Profesor"}</span>
      )}
    </header>
  );
}
