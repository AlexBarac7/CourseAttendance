import { Footer } from "./components/layout/footer";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Brand } from "./components/layout/sidebar";
import ui from "./components/ui/ui.module.css";
import styles from "./public.module.css";

// Refresh the copyright year on the statically rendered welcome page.
export const revalidate = 3600;

export default function Home() {
  return (
    <div className={styles.deep}>
      <main lang="ro">
        <section className={styles.welcome}>
          <header>
            <h1><Brand stacked /></h1>
            <p>Portal Universitar</p>
          </header>
          <h2>Prezența la curs, reinventată.</h2>
          <p>Simplu. Rapid. Transparent.</p>
          <p>O platformă digitală pentru gestionarea prezențelor academice.</p>
          <Link className={ui.primary} href="/login" lang="en">Sign in <ArrowRight size={18} /></Link>
        </section>
      </main>
      <Footer />
    </div>
  );
}
