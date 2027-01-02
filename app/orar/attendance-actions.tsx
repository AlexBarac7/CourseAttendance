import { ManualAttendance } from "../attendance/manual";
import { Play } from "lucide-react";
import { Button } from "../components/ui/button";
import ui from "../components/ui/ui.module.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
      <PendingAttempts meeting={meeting} />
      {current ? (
        <p>
          <Link className={ui.primary} href={"/prezenta/" + current.id}>
            Vezi sesiunea activă
          </Link>
        </p>
      ) : (
        <form className={styles.actions} action={start}>
          <label>
            Durata (minute) <input name="minutes" type="number" defaultValue={30} min={1} required />
          </label>
          <Button disabled={busy}>
            <Play size={16} />
            Pornește prezența
          </Button>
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

function PendingAttempts({ meeting }: { meeting: string }) {
  const [attempts, setAttempts] = useState<{ key: string; session: string; received: string; name: string }[]>([]);
  const path = "/api/attendance/" + meeting + "/fallback";
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const result = await fetch(path, { signal: controller.signal, cache: "no-store" });
      if (result.ok) setAttempts((await result.json()).attempts);
    }
    void load().catch(() => {});
    return () => controller.abort();
  }, [path]);
  if (!attempts.length) return null;
  return <details>
    <summary>Încercări în curs de validare ({attempts.length})</summary>
    <p>Confirmă manual doar dacă dispozitivul inițial nu mai poate sincroniza sesiunea.</p>
    {attempts.map(attempt => <div key={attempt.key}>
      <p>{attempt.name} · {new Date(attempt.received).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })}</p>
      <ManualAttendance save={async data => {
        const response = await fetch(path, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...Object.fromEntries(data), key: attempt.key, session: attempt.session }),
        });
        if (!response.ok) throw new Error();
        setAttempts(items => items.filter(item => item.key !== attempt.key));
      }} />
    </div>)}
  </details>;
}
