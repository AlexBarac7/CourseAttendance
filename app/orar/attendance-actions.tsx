import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../attendance/attendance.module.css";

export type Session = { id: string; meeting: string; opened: string; active: boolean };

export function AttendanceActions({
  meeting,
  role,
  sessions,
}: {
  meeting: string;
  role?: string;
  sessions: Session[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const current = sessions.find((s) => s.active);
  if (role === "student")
    return current ? (
      <p>
        <Link className={styles.action} href={"/scaneaza?session=" + current.id}>
          Înregistrează prezența
        </Link>
      </p>
    ) : null;
  if (role !== "instructor") return null;

  async function start(data: FormData) {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/api/meetings/" + meeting + "/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ minutes: Number(data.get("minutes")) }),
      });
      if (!response.ok) throw new Error();
      router.push("/prezenta/" + (await response.json()).id);
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <>
      {current ? (
        <p>
          <Link className={styles.action} href={"/prezenta/" + current.id}>
            Vezi sesiunea activă
          </Link>
        </p>
      ) : (
        <form className={styles.actions} action={start}>
          <label>
            Durata (minute) <input name="minutes" type="number" defaultValue={30} min={1} required />
          </label>
          <button className={styles.action} disabled={busy}>
            Pornește prezența
          </button>
        </form>
      )}
      {error && <p role="alert">Sesiunea nu a putut fi pornită. Încearcă din nou.</p>}
      {sessions
        .filter((s) => !s.active)
        .map((s) => (
          <p key={s.id}>
            <Link href={"/prezenta/" + s.id}>
              Rezultate · {new Date(s.opened).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })}
            </Link>
          </p>
        ))}
    </>
  );
}
