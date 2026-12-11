import Link from "next/link";
import { cookies } from "next/headers";
import { signOut } from "../auth/actions";
import { createAuthClient } from "../auth/server";
import styles from "../orar/schedule.module.css";

export default async function Account({ searchParams }: PageProps<"/account">) {
  const [{ error }, store] = await Promise.all([searchParams, cookies()]);
  const client = createAuthClient({ getAll: () => store.getAll() });
  const result = await client?.from("account_roles").select("role").maybeSingle();

  return (
    <main>
      <h1>Signed in</h1>
      {error === "logout" && <p role="alert">Sign-out failed. Try again shortly.</p>}
      <p><Link href="/orar" lang="ro" className={styles.entry}>Vezi orarul</Link></p>
      {result?.data?.role === "instructor" && (
        <p><Link href="/lista-studenti" lang="ro" className={styles.entry}>Importă lista de studenți</Link></p>
      )}
      <form action={signOut}>
        <button type="submit">Sign out</button>
      </form>
      <p><Link href="/">Home</Link></p>
    </main>
  );
}
