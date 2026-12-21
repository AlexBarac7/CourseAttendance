"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MAX_WORKBOOK_BYTES, XLSX_TYPE, type RosterIssue, type RosterList } from "../roster/format";
import { FileSpreadsheet, Upload, UsersRound } from "lucide-react";
import { Button } from "../components/ui/button";
import { FormField } from "../components/ui/form-field";
import { Table } from "../components/ui/table";
import ui from "../components/ui/ui.module.css";
import styles from "./roster.module.css";

type Course = { id: string; name: string };
type ApiResult = RosterList | { issues?: RosterIssue[]; error?: string };

function responseMessage(status: number): RosterIssue[] {
  return [{ message: status === 401 ? "Sesiunea a expirat. Autentifică-te din nou."
    : status === 403 ? "Doar un instructor alocat acestui curs poate accesa lista."
    : "Lista nu este disponibilă momentan. Încearcă din nou." }];
}

export function RosterImport() {
  const [courses, setCourses] = useState<Course[]>();
  const [course, setCourse] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [roster, setRoster] = useState<RosterList>();
  const [issues, setIssues] = useState<RosterIssue[]>([]);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCourses() {
      try {
        const response = await fetch("/api/courses", { signal: controller.signal });
        if (!response.ok) {
          setIssues(responseMessage(response.status));
          return;
        }
        const data = await response.json() as { courses: Course[] };
        setCourses(data.courses);
      } catch {
        if (!controller.signal.aborted) setIssues(responseMessage(0));
      }
    }
    void loadCourses();
    return () => controller.abort();
  }, []);

  async function loadRoster(courseId: string) {
    setCourse(courseId);
    setFile(null);
    setRoster(undefined);
    setIssues([]);
    if (!courseId) return;
    setWorking(true);
    try {
      const response = await fetch(`/api/courses/${courseId}/roster`);
      if (response.ok) setRoster(await response.json() as RosterList);
      else setIssues(responseMessage(response.status));
    } catch {
      setIssues(responseMessage(0));
    } finally {
      setWorking(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!course || !file || !roster || working) return;
    setIssues([]);
    if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > MAX_WORKBOOK_BYTES) {
      setIssues([{ message: "Alege un fișier .xlsx de cel mult 1 MB." }]);
      return;
    }
    setWorking(true);
    try {
      const response = await fetch(`/api/courses/${course}/roster`, {
        method: "POST",
        headers: { "Content-Type": XLSX_TYPE },
        body: file,
      });
      const result = await response.json() as ApiResult;
      if (response.ok && "entries" in result) setRoster(result);
      else setIssues("issues" in result && result.issues?.length ? result.issues : responseMessage(response.status));
    } catch {
      setIssues(responseMessage(0));
    } finally {
      setWorking(false);
    }
  }

  const linked = roster?.entries.filter((entry) => entry.linked).length ?? 0;
  return (
    <div className={styles.content}>
      <section className={ui.panel} aria-labelledby="import-heading">
        <h2 id="import-heading"><FileSpreadsheet size={20} />Import Excel</h2>
        <form className={styles.form} onSubmit={submit}>
          <FormField id="roster-course" label="Curs">
            <select id="roster-course" value={course} onChange={(event) => void loadRoster(event.target.value)}
              disabled={!courses?.length || working}>
              <option value="">{courses ? "Alege cursul" : "Se încarcă…"}</option>
              {courses?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </FormField>
          <FormField id="roster-file" label="Fișier Excel">
            <input key={course} id="roster-file" type="file" accept=".xlsx"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)} disabled={!roster || working} />
          </FormField>
          <Button type="submit" disabled={!roster || !file || working}>
            <Upload size={18} /> Importă
          </Button>
        </form>
        {courses?.length === 0 && <p role="status">Nu ai cursuri disponibile.</p>}
        {working && <p role="status">Se procesează…</p>}
        {issues.length > 0 && (
          <ul role="alert">
            {issues.map(({ row, message }, index) => (
              <li key={row ?? index}>{row ? `Rândul ${row}: ` : ""}{message}</li>
            ))}
          </ul>
        )}
      </section>
      {roster && (
        <section className={ui.panel} aria-labelledby="roster-heading">
          <h2 id="roster-heading"><UsersRound size={20} />Studenți</h2>
          {roster.entries.length === 0 ? <p role="status">Lista este goală.</p> : (
            <>
              <p role="status">
                {roster.entries.length} în listă · {linked} cu cont asociat · {roster.entries.length - linked} în așteptare
              </p>
              <Table label="Studenți" columns={["Student", "Grupă", "Cont"]}>
                {roster.entries.map(({ matriculationNumber, fullName, group, linked }) => (
                  <tr key={matriculationNumber}>
                    <td>{fullName}</td>
                    <td>{group}</td>
                    <td>{linked ? "Cont asociat" : "În așteptare"}</td>
                  </tr>
                ))}
              </Table>
            </>
          )}
        </section>
      )}
    </div>
  );
}
