import Link from "next/link";
import { signOut } from "../auth/actions";
import styles from "../orar/schedule.module.css";

export default async function Account({ searchParams }: PageProps<"/account">) {
  const { error } = await searchParams;

  return (
    <main>
      <h1>Signed in</h1>
      {error === "logout" && <p role="alert">Sign-out failed. Try again shortly.</p>}
      <p><Link href="/orar" lang="ro" className={styles.entry}>Vezi orarul</Link></p>
      <form action={signOut}>
        <button type="submit">Sign out</button>
      </form>
      <p><Link href="/">Home</Link></p>
    </main>
  );
}
