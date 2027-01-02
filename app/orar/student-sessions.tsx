import { reasons, statuses, type Correction } from "../attendance/correction";
import type { summarizeAttendance } from "../attendance/summary";
import { History, ScanQrCode } from "lucide-react";
import { AttendanceStatus } from "../components/ui/attendance-status";
import ui from "../components/ui/ui.module.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./schedule.module.css";

type Session = {
  id: string;
  meeting: string;
  in_history: boolean;
  course_id: string;
  starts_at: string;
  course: string;
  subgroup: string;
  active: boolean;
  expires_at: string;
  checked_in_at: string | null;
  status: "clarification" | "pending" | "rejected" | "present" | "late" | "absent" | "excused" | null;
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
  if (session.status === "clarification") return <strong>În curs de clarificare</strong>;
  if (session.status === "pending") return <strong>În curs de validare</strong>;
  if (session.status === "rejected") return <strong>Prezență respinsă · Încercare în afara sesiunii sau înscriere retrasă</strong>;
  if (session.unregistered) return <strong>Neînregistrat · Înscriere după închiderea sesiunii</strong>;
  if (session.status === "excused") return <strong className={ui.badge}>Absență motivată</strong>;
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
  const [receipt, setReceipt] = useState<{ id: string; duplicate: boolean }>();
  useEffect(() => {
    const value = sessionStorage.getItem("check-in");
    if (value) {
      sessionStorage.removeItem("check-in");
      queueMicrotask(() => setReceipt(JSON.parse(value)));
    }
  }, []);
  const active = sessions?.filter(s => s.active || s.status === "pending" || s.status === "clarification" || s.id === receipt?.id);
  useEffect(() => {
    if (receipt) document.getElementById("sesiuni-active")?.scrollIntoView();
  }, [receipt]);
  return (
    <>
    <Link className={ui.primary} href="/scaneaza"><ScanQrCode size={20} /> Scanează QR</Link>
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
          <div className={styles.session} key={session.id} style={session.id === receipt?.id ? { background: "#eef0ff", padding: "1rem" } : undefined}>
            <div>
              <strong>
                {session.course} · {session.subgroup}
              </strong>
              {session.active && <p>Deschisă până la {clock.format(new Date(session.expires_at))}</p>}
              {session.id === receipt?.id && session.status && session.status !== "clarification" && session.status !== "pending" && session.status !== "rejected" &&
                <p>{session.status === "absent" ? "Absență înregistrată. Consultă istoricul prezențelor."
                  : !session.checked_in_at ? "Prezență înregistrată manual."
                  : (receipt.duplicate ? "Prezență deja înregistrată" : "Prezență înregistrată") +
                    (session.status === "late" ? " cu întârziere" : "")}</p>}
              {(session.status === "pending" || session.status === "rejected") && session.checked_in_at &&
                <p>Primire · {clock.format(new Date(session.checked_in_at))}</p>}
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
    </>
  );
}

export function MeetingAttendance({ sessions }: { sessions: Session[] }) {
  return sessions
    .filter((session) => session.active || session.in_history || session.status === "pending")
    .map((session) => (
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

type CourseSummary = ReturnType<typeof summarizeAttendance> & {
  id: string;
  name: string;
  period: { start: string; end: string } | null;
  upcoming: { id: string; starts_at: string }[];
};

export function AttendanceOverview({ sessions }: { sessions: Session[] | null | undefined }) {
  const [courses, setCourses] = useState<CourseSummary[] | null>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/attendance/summary", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setCourses(data.courses);
      } catch {
        if (!controller.signal.aborted) setCourses(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [sessions]);
  return (
    <section className={ui.panel} aria-labelledby="overview-heading">
      <h2 id="overview-heading">Situația prezențelor</h2>
      {!courses ? <p role="status">{courses === null ? "Situația nu este disponibilă. Se reîncearcă automat." : "Se încarcă situația…"}</p>
        : courses.length === 0 ? <p>Nu ești înscris încă la niciun curs.</p>
        : <div className={styles.overview}>{courses.map((course) => (
          <section key={course.id}>
            <h3>Prezențe · {course.name}</h3>
            <p><strong>{course.present + course.excused} / {course.total}</strong> întâlniri eligibile
              {course.percentage !== null && <> · <strong>{course.percentage}%</strong></>}</p>
            <p>{course.excused} motivate · {course.late} întârzieri · {course.absent} absențe</p>
            {course.period ? <p>Perioada: {course.period.start} – {course.period.end}</p>
              : <p>Toate întâlnirile înregistrate. Perioada și limita nu sunt confirmate.</p>}
            {course.warning && <p className={styles.warning} data-level={course.warning.index}>
              <strong>{course.warning.label}</strong> · {course.absent} din {course.allowed} absențe permise
            </p>}
            {course.clarification > 0 && <p>În curs de clarificare · {course.clarification}</p>}
            {course.unregistered > 0 && <p>{course.unregistered} întâlniri „Neînregistrat” sunt excluse temporar din calcul.</p>}
            <p>Procentul afișat nu confirmă eligibilitatea finală pentru examen.</p>
            <a href={"#istoric-" + course.id} onClick={() => {
              const history = document.getElementById("istoric-" + course.id);
              if (history instanceof HTMLDetailsElement) history.open = true;
            }}>Vezi istoricul</a>
            <h4>Activități viitoare</h4>
            {course.upcoming.length ? <ul>{course.upcoming.map((meeting) => (
              <li key={meeting.id}>{meetingDate.format(new Date(meeting.starts_at))}</li>
            ))}</ul> : <p>Nu există întâlniri viitoare programate.</p>}
          </section>
        ))}</div>}
    </section>
  );
}

export function AttendanceHistory({
  courses,
  sessions,
}: {
  courses: { id: string; name: string }[];
  sessions: Session[];
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const meetings = sessions
    .filter((s) => s.in_history && (s.status || s.unregistered))
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  return (
    <section className={ui.panel} aria-labelledby="history-heading">
      <h2 id="history-heading">
        <History size={20} />
        Istoricul prezențelor
      </h2>
      {courses.map((course) => {
        const entries = meetings.filter((s) => s.course_id === course.id);
        const count = entries.filter((s) => s.status === "present" || s.status === "late" || s.status === "excused").length;
        return (
          <details className={styles.history} key={course.id} id={"istoric-" + course.id}>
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
                    <button className={styles.historyMeeting}
                      aria-expanded={Boolean(expanded[session.meeting])}
                      aria-controls={"detalii-" + session.meeting}
                      onClick={() => setExpanded((values) => ({ ...values, [session.meeting]: !values[session.meeting] }))}>
                        <span>{meetingDate.format(new Date(session.starts_at))} · Grupa {session.subgroup}</span>
                        <Confirmation session={session} />
                    </button>
                    {session.status === "absent" && <p><Link href={"/motivari?course=" + course.id + "&meeting=" + session.meeting}>
                      Solicită motivarea
                    </Link></p>}
                    <div id={"detalii-" + session.meeting} hidden={!expanded[session.meeting]}>
                    {session.checked_in_at && <p>Înregistrare: {meetingDate.format(new Date(session.checked_in_at))}</p>}
                    {!session.corrections?.length && <p>Nu există corecții manuale.</p>}
                    {session.corrections?.map((change, i) => (
                      <p key={i}>
                        {new Date(change.at).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })} ·{" "}
                        {change.previous === "clarification" ? "În curs de clarificare" : change.previous === "unregistered" ? "Neînregistrat" : statuses[change.previous]} →{" "}
                        {statuses[change.status]} · {reasons[change.reason]}
                      </p>
                    ))}
                    </div>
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
