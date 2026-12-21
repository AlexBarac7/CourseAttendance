import { Brand } from "./sidebar";
import styles from "./layout.module.css";

export function Footer() {
  return (
    <footer className={styles.footer} lang="ro">
      <div><Brand /> Portal Universitar</div>
      <span>© {new Date().getFullYear()} ePrezent</span>
    </footer>
  );
}
