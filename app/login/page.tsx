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
    <main className={styles.deep}>
      <section>
        <Brand />
        <h1>Sign in</h1>
        {error === "credentials" && <p role="alert">Check your email and password.</p>}
        {error === "unavailable" && <p role="alert">Sign-in is unavailable. Try again shortly.</p>}
        <form action={signIn}>
          <FormField id="email" label="Email">
            <input id="email" name="email" type="email" autoComplete="username" required />
          </FormField>
          <FormField id="password" label="Password">
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </FormField>
          <Button type="submit">Sign in <ArrowRight size={18} /></Button>
        </form>
        <Link href="/">Home</Link>
      </section>
    </main>
  );
}
