import { countsAsPresent, reasons, statuses, type Correction } from "../attendance/correction";
import { History, ScanQrCode } from "lucide-react";
import { AttendanceStatus } from "../components/ui/attendance-status";
import ui from "../components/ui/ui.module.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./schedule.module.css";

type Session = {
  id: string;
  meeting: string;
  course_id: string;
  starts_at: string;
  course: string;
  subgroup: string;
  active: boolean;
  expires_at: string;
  checked_in_at: string | null;
  status: "present" | "late" | "absent" | null;
  reason?: string;
  corrections?: Omit<Correction, "note">[];
  unregistered?: boolean;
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
  if (session.unregistered) return <strong>Neînregistrat · Înscriere după închiderea sesiunii</strong>;
  if (session.status === "absent")
    return (
      <strong>
        Absent{session.checked_in_at && " · " + clock.format(new Date(session.checked_in_at))}
        {session.reason && " · " + session.reason}
      </strong>
    );
  return (
    <AttendanceStatus status={session.status}>
      {session.status === "late" ? "Prezent cu întârziere" : "Prezent"}
      {session.checked_in_at && " · " + clock.format(new Date(session.checked_in_at))}
    </AttendanceStatus>
  );
}

export function ActiveSessions({ sessions }: { sessions: Session[] | null | undefined }) {
  const active = sessions?.filter((session) => session.active);
  return (
    <section id="sesiuni-active" className={ui.panel} aria-labelledby="live-heading" aria-live="polite">
      <h2 id="live-heading">
        <ScanQrCode size={20} />
        Sesiuni active
      </h2>
      {!active ? (
        <p>
          {sessions === null ? "Sesiunile nu sunt disponibile. Se reîncearcă automat." : "Se verifică sesiunile…"}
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
            {session.status || session.unregistered ? (
              <Confirmation session={session} />
            ) : (
              <Link className={ui.primary} href={"/scaneaza?session=" + session.id}>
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
      {session.status || session.unregistered ? (
        <Confirmation session={session} />
      ) : (
        <Link href={"/scaneaza?session=" + session.id}>Sesiune activă · Deschide</Link>
      )}
    </p>
  ));
}

const meetingDate = new Intl.DateTimeFormat("ro-RO", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Bucharest",
});

export function AttendanceHistory({
  courses,
  sessions,
}: {
  courses: { id: string; name: string }[];
  sessions: Session[];
}) {
  // A meeting can be reopened. Keep its earliest successful check-in.
  const attended = new Map<string, Session>();
  for (const session of sessions) {
    if (!session.status && !session.unregistered) continue;
    const previous = attended.get(session.meeting);
    const rank = (s: Session) => (s.unregistered ? 0 : s.status === "absent" ? 1 : 2);
    if (
      !previous ||
      rank(session) > rank(previous) ||
      (rank(session) === rank(previous) &&
        Date.parse(session.checked_in_at ?? session.starts_at) <
          Date.parse(previous.checked_in_at ?? previous.starts_at))
    ) {
      attended.set(session.meeting, session);
    }
  }
  const meetings = [...attended.values()].sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  return (
    <section className={ui.panel} aria-labelledby="history-heading">
      <h2 id="history-heading">
        <History size={20} />
        Istoricul prezențelor
      </h2>
      {courses.map((course) => {
        const entries = meetings.filter((s) => s.course_id === course.id);
        const count = entries.filter((s) => countsAsPresent(s.status)).length;
        return (
          <details className={styles.history} key={course.id}>
            <summary>
              {course.name}
              <strong>
                {count} {count === 1 ? "prezență" : "prezențe"}
              </strong>
            </summary>
            {entries.length === 0 ? (
              <p>Nu ai încă prezențe înregistrate la această materie.</p>
            ) : (
              <ul className={styles.meetings}>
                {entries.map((session) => (
                  <li key={session.meeting}>
                    <div>
                      {meetingDate.format(new Date(session.starts_at))} · Grupa {session.subgroup}
                    </div>
                    <Confirmation session={session} />
                    {session.corrections?.map((change, i) => (
                      <p key={i}>
                        {new Date(change.at).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })} ·{" "}
                        {change.previous === "unregistered" ? "Neînregistrat" : statuses[change.previous]} →{" "}
                        {statuses[change.status]} · {reasons[change.reason]}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </details>
        );
      })}
    </section>
  );
}
