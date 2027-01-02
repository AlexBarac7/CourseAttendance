"use client";

import { BookOpen, CalendarDays, UsersRound } from "lucide-react";
import ui from "../components/ui/ui.module.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AttendanceActions, type Session } from "./attendance-actions";
import { SyncStatus } from "../attendance/sync-status";
import { OfflineAvailability } from "./offline";
import { ActiveSessions, AttendanceHistory, AttendanceOverview, MeetingAttendance, useStudentSessions } from "./student-sessions";
import styles from "./schedule.module.css";

type Option = { id: string; name: string };
type Meeting = { id: string; starts_at: string };
type LoadResult<T> = { url: string; items: T[]; role?: string; sessions?: Session[] } | { url: string; status: number };

function useScheduleData<T>(url: string | null, field: "courses" | "groups" | "meetings") {
  const [result, setResult] = useState<LoadResult<T>>();

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    async function load(path: string) {
      try {
        const response = await fetch(path, { signal: controller.signal });
        const data = response.ok ? await response.json() : null;
        const result: LoadResult<T> = response.ok
          ? { url: path, items: data[field], role: data.role, sessions: data.sessions }
          : { url: path, status: response.status };
        if (!controller.signal.aborted) setResult(result);
      } catch {
        if (!controller.signal.aborted) setResult({ url: path, status: 0 });
      }
    }

    void load(url);
    const refresh = () => void load(url);
    window.addEventListener("attendance-synced", refresh);
    controller.signal.addEventListener("abort", () => window.removeEventListener("attendance-synced", refresh));
    return () => controller.abort();
  }, [url, field]);

  return result?.url === url ? result : undefined;
}

function LoadMessage({ status }: { status?: number }) {
  if (status === undefined) return <p role="status">Se încarcă…</p>;
  if (status === 401) {
    return <p role="alert">Sesiunea a expirat. <Link href="/login">Autentifică-te din nou</Link>.</p>;
  }
  if (status === 403) return <p role="alert">Contul tău nu are acces la aceste date.</p>;
  return <p role="alert">Datele nu sunt disponibile momentan. Reîncarcă pagina și încearcă din nou.</p>;
}

function Picker({ options, selected, onSelect }: {
  options: Option[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className={styles.options}>
      {options.map(({ id, name }) => (
        <button key={id} type="button" aria-pressed={selected === id} onClick={() => onSelect(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

const localDateTime = new Intl.DateTimeFormat("ro-RO", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Bucharest",
});

export function Schedule({ student, instructor }: { student: boolean; instructor: boolean }) {
  const sessions = useStudentSessions(student);
  const [course, setCourse] = useState("");
  const [group, setGroup] = useState("");
  const groupsUrl = course ? `/api/courses/${course}/groups` : null;
  const courses = useScheduleData<Option>("/api/courses", "courses");
  const groups = useScheduleData<Option>(groupsUrl, "groups");
  const meetings = useScheduleData<Meeting>(groupsUrl && group ? `${groupsUrl}/${group}/meetings` : null, "meetings");

  function selectCourse(id: string) {
    if (course === id) return;
    setCourse(id);
    setGroup("");
  }

  return (
    <>
      {instructor && <SyncStatus />}
      {student && <ActiveSessions sessions={sessions} />}
      {student && <AttendanceOverview sessions={sessions} />}
      {student && sessions && courses && "items" in courses && courses.items.length > 0 && (
        <AttendanceHistory courses={courses.items} sessions={sessions} />
      )}
      <div className={`${ui.panel} ${styles.pickers}`}>
        <section aria-labelledby="course-heading">
          <h2 id="course-heading"><BookOpen size={20} />Curs</h2>
          {courses && "items" in courses ? (
            courses.items.length > 0
              ? <Picker options={courses.items} selected={course} onSelect={selectCourse} />
              : <p role="status">Nu ai cursuri disponibile.</p>
          ) : <LoadMessage status={courses?.status} />}
          {instructor && course && (
            <Link href={`/rapoarte?course=${course}`}>Vezi raportul</Link>
          )}
        </section>
        {course && (
          <section aria-labelledby="group-heading">
            <h2 id="group-heading"><UsersRound size={20} />Grupă</h2>
            {groups && "items" in groups ? (
              groups.items.length > 0
                ? <Picker options={groups.items} selected={group} onSelect={setGroup} />
                : <p role="status">Nu ai grupe disponibile pentru acest curs.</p>
            ) : <LoadMessage status={groups?.status} />}
          </section>
        )}
      </div>
      {group && (
        <section className={ui.panel} aria-labelledby="meetings-heading">
          <h2 id="meetings-heading"><CalendarDays size={20} />Întâlniri</h2>
          {meetings && "items" in meetings ? (
            meetings.items.length > 0 ? (
              <ul className={styles.meetings}>
                {meetings.items.map(({ id, starts_at }) => {
                  const start = new Date(starts_at);
                  return (
                    <li key={id}>
                      {Number.isFinite(start.getTime())
                        ? <time dateTime={starts_at}>{localDateTime.format(start)}</time>
                        : "Data întâlnirii nu este disponibilă."}
                      {instructor && meetings.role === "instructor" && <OfflineAvailability meeting={id} startsAt={starts_at} />}
                      {student ? <MeetingAttendance sessions={sessions?.filter(s => s.meeting === id) ?? []} /> :
                      <AttendanceActions meeting={id} role={meetings.role}
                        sessions={meetings.sessions?.filter(session => session.meeting === id) ?? []} />}
                    </li>
                  );
                })}
              </ul>
            ) : <p role="status">Nu sunt întâlniri programate pentru această grupă.</p>
          ) : <LoadMessage status={meetings?.status} />}
        </section>
      )}
    </>
  );
}
