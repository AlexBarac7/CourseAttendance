import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Brand } from "./components/layout/sidebar";
import ui from "./components/ui/ui.module.css";
import styles from "./public.module.css";

export default function Home() {
  return (
    <main className={styles.deep} lang="ro">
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
  );
}
