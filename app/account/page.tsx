import Link from "next/link";
import { CalendarDays, FileCheck, LogOut, UsersRound } from "lucide-react";
import { signOut } from "../auth/actions";
import { AppShell } from "../components/layout/app-shell";
import { navigationRole } from "../components/layout/role";
import { Button } from "../components/ui/button";
import ui from "../components/ui/ui.module.css";
import styles from "../public.module.css";

export default async function Account({ searchParams }: PageProps<"/account">) {
  const [{ error }, role] = await Promise.all([searchParams, navigationRole()]);
  return (
    <AppShell role={role} current="account">
      <h1 lang="en">Signed in</h1>
      <section className={styles.account}>
        {error === "logout" && <p lang="en" role="alert">Sign-out failed. Try again shortly.</p>}
        <Link href="/orar" className={ui.primary}><CalendarDays size={18} />Vezi orarul</Link>
        {role === "instructor" && (
          <Link href="/lista-studenti" className={ui.secondary}><UsersRound size={18} />Importă lista de studenți</Link>
        )}
        {(role === "student" || role === "instructor") && (
          <Link href="/motivari" className={ui.secondary}><FileCheck size={18} />Motivări</Link>
        )}
        <form action={signOut} lang="en">
          <Button variant="secondary" type="submit"><LogOut size={18} /> Sign out</Button>
        </form>
        <Link lang="en" href="/">Home</Link>
      </section>
    </AppShell>
  );
}
