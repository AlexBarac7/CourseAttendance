import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./schedule.module.css";

type Session = {
  id: string;
  meeting: string;
  course: string;
  subgroup: string;
  active: boolean;
  expires_at: string;
  checked_in_at: string | null;
  status: "present" | "late" | null;
};

export function useStudentSessions(enabled: boolean) {
  const [sessions, setSessions] = useState<Session[] | null>();
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    async function refresh() {
      clearTimeout(timer);
      controller?.abort();
      if (document.hidden) return;
      controller = new AbortController();
      const { signal } = controller;
      try {
        const response = await fetch("/api/attendance/mine", { signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!signal.aborted) setSessions(data.sessions);
      } catch {
        if (!signal.aborted) setSessions(null);
      }
      if (!signal.aborted) timer = setTimeout(refresh, 4000);
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled]);
  return sessions;
}

const clock = new Intl.DateTimeFormat("ro-RO", { timeStyle: "short", timeZone: "Europe/Bucharest" });

function Confirmation({ session }: { session: Session }) {
  return (
    <strong className={styles.confirmed}>
      {session.status === "late" ? "Prezent cu întârziere" : "Prezent"}
      {session.checked_in_at && " · " + clock.format(new Date(session.checked_in_at))}
    </strong>
  );
}

export function ActiveSessions({ sessions }: { sessions: Session[] | null | undefined }) {
  const active = sessions?.filter((session) => session.active);
  return (
    <section className={styles.live} aria-labelledby="live-heading" aria-live="polite">
      <h2 id="live-heading">Sesiuni active</h2>
      {!active ? (
        <p>
          {sessions === null
            ? "Sesiunile nu sunt disponibile. Se reîncearcă automat."
            : "Se verifică sesiunile…"}
        </p>
      ) : active.length === 0 ? (
        <p>Nu ai sesiuni active.</p>
      ) : (
        active.map((session) => (
          <div className={styles.session} key={session.id}>
            <div>
              <strong>
                {session.course} · {session.subgroup}
              </strong>
              <p>Deschisă până la {clock.format(new Date(session.expires_at))}</p>
            </div>
            {session.status ? (
              <Confirmation session={session} />
            ) : (
              <Link className={styles.entry} href={"/scaneaza?session=" + session.id}>
                Înregistrează prezența
              </Link>
            )}
          </div>
        ))
      )}
    </section>
  );
}

export function MeetingAttendance({ sessions }: { sessions: Session[] }) {
  return sessions.map((session) => (
    <p key={session.id}>
      {session.status ? (
        <Confirmation session={session} />
      ) : (
        <Link className={styles.back} href={"/scaneaza?session=" + session.id}>
          Sesiune activă · Deschide
        </Link>
      )}
    </p>
  ));
}
