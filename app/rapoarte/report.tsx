"use client";

import { useEffect, useState } from "react";
import type { CourseReport as Report } from "../attendance/course-report";
import { periodName, reportHeaders, reportLabels, reportValues, situation, type Filter } from "../attendance/report-presentation";
import { Button } from "../components/ui/button";
import ui from "../components/ui/ui.module.css";
import styles from "./report.module.css";
import { StudentPanel } from "./student-panel";

type Course = { id: string; name: string };
type Period = { start: string; end: string };
type Data = { periods: Period[]; report: Report | null };
type Group = Report["groups"][number];
export type Student = Group["students"][number];
export type Selection = { student: Student; group: Group };
function normalize(input: string) {
  return input.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function ReportTable({ report, refresh, course }: { report: Report; refresh: () => void; course: string }) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  async function download() {
    setDownloadError(false);
    setDownloading(true);
    try {
      const { start, end } = report.period;
      const params = new URLSearchParams({ start, end });
      const response = await fetch(`/api/courses/${course}/report/export?${params}`);
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `prezenta-${start}-${end}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  }

  const [groupId, setGroup] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string>();
  const categories = reportLabels(report.periodEnded);
  const rows = report.groups.flatMap((group) => group.students.map((student) => ({
    group, student, state: situation(student, report.periodEnded),
    id: group.id + ":" + (student.studentId ?? "pending:" + student.matriculation),
  })));
  const scoped = rows.filter(({ group }) => !groupId || group.id === groupId);
  const query = normalize(search);
  const visible = scoped.filter(({ student, state }) =>
    (filter === "all" || state === filter) &&
    (normalize(student.name).includes(query) || normalize(student.matriculation ?? "").includes(query)));
  const selection = rows.find((row) => row.id === selected);
  const pending = report.groups.filter((group) => group.pending.length && (!groupId || group.id === groupId));
  return (
    <>
      <section className={ui.panel} aria-label="Regula de prezență">
        <h2>Regula de prezență</h2>
        {report.allowed === null ? <p>Perioada sau regula de prezență nu este confirmată.</p> :
          <p>Absențe permise: <strong>{report.allowed}</strong>. Pragul se calculează separat pentru fiecare semigrupă.
            {report.periodEnded ? " Situația finală așteaptă confirmarea." : " Situație curentă."}</p>}
        {pending.map((group) => <p key={group.id}>{group.name} · Întâlniri de verificat: {group.pending.length}</p>)}
      </section>
      <div className={styles.cards}>
        {(Object.keys(categories) as Filter[]).map((key) => (
          <button key={key} className={styles.card} data-state={key} aria-pressed={key === filter}
            onClick={() => setFilter(key)}>
            {categories[key]}
            <strong>{key === "all" ? scoped.length : scoped.filter((row) => row.state === key).length}</strong>
          </button>
        ))}
      </div>
      <section className={`${ui.panel} ${styles.panel}`} aria-label="Situația studenților">
        <div className={styles.fields}>
          <label>Caută student<input type="search" placeholder="Nume sau număr matricol" value={search}
            onChange={(event) => setSearch(event.target.value)} /></label>
          <label>Semigrupa<select aria-label="Semigrupa" value={groupId} onChange={(event) => setGroup(event.target.value)}>
            <option value="">Toate semigrupele</option>
            {report.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select></label>
          <label>Situația<select aria-label="Situația" value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
            {(Object.keys(categories) as Filter[]).map((key) =>
              <option key={key} value={key}>{key === "all" ? "Toate situațiile" : categories[key]}</option>)}
          </select></label>
        </div>
        <div className={styles.scroll} tabIndex={0} role="region" aria-label="Tabelul studenților">
          <table className={styles.table}>
            <thead><tr>
              {reportHeaders.map((label) => <th scope="col" key={label}>{label}</th>)}
            </tr></thead>
            <tbody>{visible.map(({ student, group, state, id }) => {
              const [name, ...values] = reportValues(student, group.name);
              return <tr key={id} onClick={() => setSelected(id)}>
                <th scope="row"><button aria-haspopup="dialog">{name}</button></th>
                {values.map((value, i) => <td key={i}>{value}</td>)}
                <td><span className={ui.badge} data-state={state}>{categories[state]}</span></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {!visible.length && <p role="status">Nu există studenți pentru selecția curentă.</p>}
      </section>
      {selection && <StudentPanel selection={selection} label={categories[selection.state]}
        state={selection.state} refresh={refresh} close={() => setSelected(undefined)} />}
      <section className={styles.export} aria-label="Export Excel">
        <div>
          <strong>{report.course} · {periodName(report.period)}</strong>
          <p>{report.groups.map((group) => group.name).join(", ")} · {rows.length} studenți</p>
          <p>Filtrele aplicate nu afectează exportul.</p>
          {downloadError && <p role="alert">Fișierul nu a putut fi descărcat. Încearcă din nou.</p>}
        </div>
        <Button disabled={downloading} onClick={download}>
          {downloading ? "Se pregătește fișierul…" : "Descarcă Excel"}
        </Button>
      </section>
    </>
  );
}

function CourseReport({ course }: { course: string }) {
  const [data, setData] = useState<Data>();
  const [period, setPeriod] = useState<Period>();
  const [custom, setCustom] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  function refresh() {
    setLoading(true);
    setError("");
    setRevision((value) => value + 1);
  }
  function changePeriod(next: Period) {
    setPeriod(next);
    setData((previous) => previous && { ...previous, report: null });
    refresh();
  }
  useEffect(() => {
    const controller = new AbortController();
    const params = period ? "?" + new URLSearchParams({ start: period.start, end: period.end }) : "";
    fetch(`/api/courses/${course}/report${params}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((result: Data) => {
        if (controller.signal.aborted) return;
        setData(result);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError("Raportul nu a putut fi încărcat.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [course, period, revision]);

  const selected = data?.report?.period;
  const index = data?.periods.findIndex((p) => p.start === selected?.start && p.end === selected?.end) ?? -1;
  return (
    <>
      <section className={`${ui.panel} ${styles.fields}`}>
        <label>Semestrul sau perioada
          <select value={custom ? "custom" : index < 0 ? "" : index} onChange={(event) => {
            const value = event.target.value;
            setCustom(value === "custom");
            if (value !== "custom" && data) changePeriod(data.periods[Number(value)]);
          }}>
            <option value="" disabled>Alege perioada</option>
            {data?.periods.map((p, i) => <option key={p.start} value={i}>{periodName(p)}</option>)}
            <option value="custom">Perioadă personalizată</option>
          </select>
        </label>
        {custom && <form className={styles.fields} onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const start = String(fields.get("start"));
          const end = String(fields.get("end"));
          if (start > end) {
            setError("Data de început trebuie să fie înaintea datei de sfârșit.");
            return;
          }
          changePeriod({ start, end });
        }}>
          <label>De la<input type="date" name="start" defaultValue={selected?.start} required /></label>
          <label>Până la<input type="date" name="end" defaultValue={selected?.end} required /></label>
          <Button>Aplică perioada</Button>
        </form>}
      </section>
      {loading && !data?.report && <p role="status">Se încarcă raportul…</p>}
      {error && <p role="alert">{error} <button onClick={refresh}>Reîncearcă</button></p>}
      {data?.report && <ReportTable course={course} report={data.report} refresh={refresh} />}
    </>
  );
}

export function Reports({ initialCourse }: { initialCourse: string }) {
  const [courses, setCourses] = useState<Course[]>();
  const [course, setCourse] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/courses", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(({ courses }: { courses: Course[] }) => {
        if (controller.signal.aborted) return;
        setCourses(courses);
        if (courses.some((item) => item.id === initialCourse)) setCourse(initialCourse);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [initialCourse]);
  return (
    <>
      <section className={`${ui.panel} ${styles.fields}`}>
        <label>Disciplina
          <select value={course} onChange={(event) => setCourse(event.target.value)}>
            <option value="">Alege disciplina</option>
            {courses?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        {failed && <p role="alert">Disciplinele nu au putut fi încărcate.</p>}
        {courses?.length === 0 && <p>Nu ai discipline disponibile.</p>}
      </section>
      {course && <CourseReport key={course} course={course} />}
    </>
  );
}
