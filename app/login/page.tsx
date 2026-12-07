import Link from "next/link";
import { signIn } from "../auth/actions";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;

  return (
    <main>
      <h1>Sign in</h1>
      {error === "credentials" && <p role="alert">Check your email and password.</p>}
      {error === "unavailable" && <p role="alert">Sign-in is unavailable. Try again shortly.</p>}
      <form action={signIn}>
        <p>
          <label htmlFor="email">Email</label>{" "}
          <input id="email" name="email" type="email" autoComplete="username" required />
        </p>
        <p>
          <label htmlFor="password">Password</label>{" "}
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </p>
        <button type="submit">Sign in</button>
      </form>
      <p><Link href="/">Home</Link></p>
    </main>
  );
}
