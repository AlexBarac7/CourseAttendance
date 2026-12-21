import { Footer } from "./footer";
import styles from "../../public.module.css";

export function PublicPage({ login = false, children }: { login?: boolean; children: React.ReactNode }) {
  return (
    <div className={styles.deep} lang="ro">
      <main className={login ? styles.login : styles.home}>
        {children}
      </main>
      <Footer />
    </div>
  );
}
