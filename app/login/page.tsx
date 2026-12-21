import { Footer } from "../components/layout/footer";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { signIn } from "../auth/actions";
import { Brand } from "../components/layout/sidebar";
import { FormField } from "../components/ui/form-field";
import { Button } from "../components/ui/button";
import styles from "../public.module.css";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;

  return (
    <div className={styles.deep}>
      <main lang="ro">
        <section>
          <Brand />
          <h1>Autentificare</h1>
          {error === "credentials" && <p role="alert">Verifică adresa de e-mail și parola.</p>}
          {error === "unavailable" && <p role="alert">Autentificarea este indisponibilă momentan. Încearcă din nou în câteva minute.</p>}
          <form action={signIn}>
            <FormField id="email" label="Email">
              <input id="email" name="email" type="email" autoComplete="username" required />
            </FormField>
            <FormField id="password" label="Parolă">
              <input id="password" name="password" type="password" autoComplete="current-password" required />
            </FormField>
            <Button type="submit">Autentificare <ArrowRight size={18} /></Button>
          </form>
          <Link href="/">Acasă</Link>
        </section>
      </main>
      <Footer />
    </div>
  );
}
