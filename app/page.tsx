import Link from "next/link";
import { ArrowRight, CalendarCheck, ChartColumnIncreasing, ShieldCheck } from "lucide-react";
import { PublicPage } from "./components/layout/public-page";
import { Brand } from "./components/layout/sidebar";
import ui from "./components/ui/ui.module.css";
import styles from "./public.module.css";

// Refresh the copyright year on the statically rendered welcome page.
export const revalidate = 3600;

export default function Home() {
  const features = [
    {
      Icon: CalendarCheck,
      title: "Prezență clară",
      description: "Înregistrează și consultă prezențele, simplu și rapid.",
    },
    {
      Icon: ShieldCheck,
      title: "Validare securizată",
      description: "Coduri QR dinamice pentru o prezență corectă și sigură.",
    },
    {
      Icon: ChartColumnIncreasing,
      title: "Evidență",
      description: "Urmărește situația prezențelor pentru fiecare curs, într-un singur loc.",
    },
  ];

  return (
    <PublicPage>
      <section className={styles.welcome}>
        <header>
          <h1><Brand stacked /></h1>
          <p>Portal Universitar</p>
        </header>
        <h2>Prezența la curs, reinventată.</h2>
        <p>Simplu. Rapid. Transparent.</p>
        <p>O platformă digitală pentru gestionarea prezențelor academice.</p>
        <Link className={ui.primary} href="/login">Autentificare <ArrowRight size={22} /></Link>
      </section>
      <ul className={styles.features}>
        {features.map(({ Icon, title, description }) => (
          <li key={title}>
            <span><Icon aria-hidden strokeWidth={2} /></span>
            <div>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
          </li>
        ))}
      </ul>
    </PublicPage>
  );
}
