import { Footer } from "./footer";
import { Sidebar, type Navigation } from "./sidebar";
import { Header } from "./header";
import { BottomNavigation } from "./bottom-navigation";
import styles from "./layout.module.css";

export function AppShell({ children, ...props }: Navigation & { children: React.ReactNode }) {
  return (
    <div lang="ro" className={styles.shell} data-student={props.role === "student"}>
      <aside><Sidebar {...props} /></aside>
      <div className={styles.workspace}>
        <Header {...props} />
        <main className={styles.content}>{children}</main>
        <Footer />
      </div>
      {props.role === "student" && <BottomNavigation {...props} />}
    </div>
  );
}
