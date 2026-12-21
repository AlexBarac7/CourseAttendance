import Link from "next/link";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { signIn } from "../auth/actions";
import { PublicPage } from "../components/layout/public-page";
import { Brand } from "../components/layout/sidebar";
import { FormField } from "../components/ui/form-field";
import { Button } from "../components/ui/button";
import styles from "../public.module.css";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;

  return (
    <PublicPage login>
      <section className={styles.formPanel}>
        <header>
          <Brand />
          <p>Portal Universitar</p>
        </header>
        <h1>Autentificare</h1>
        {error === "credentials" && <p role="alert">Verifică adresa de e-mail și parola.</p>}
        {error === "unavailable" && <p role="alert">Autentificarea este indisponibilă momentan. Încearcă din nou în câteva minute.</p>}
        <form action={signIn}>
          <FormField id="email" label="Email">
            <div className={styles.input}>
              <Mail aria-hidden size={19} />
              <input id="email" name="email" type="email" placeholder="Introdu adresa de e-mail" autoComplete="username" required />
            </div>
          </FormField>
          <FormField id="password" label="Parolă">
            <div className={styles.input}>
              <LockKeyhole aria-hidden size={19} />
              <input id="password" name="password" type="password" placeholder="Introdu parola" autoComplete="current-password" required />
            </div>
          </FormField>
          <Button type="submit">Autentificare <ArrowRight size={18} /></Button>
        </form>
        <Link href="/">Acasă</Link>
      </section>
    </PublicPage>
  );
}
