"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import styles from "../../attendance/attendance.module.css";

type Row = { name: string; status: "late" | "present" | null; checked_in_at: string | null };
type Details = { course: string; group: string; starts_at: string; expires_at: string };
function time(date: string) {
  return new Date(date).toLocaleTimeString("ro-RO", {
    timeZone: "Europe/Bucharest",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export default function Panel({ params }: PageProps<"/prezenta/[id]">) {
  const { id } = use(params);
  const path = "/api/attendance/" + id;
  const [info, setInfo] = useState<Details>();
  const [data, setData] = useState<{ rows: Row[]; active: boolean }>();
  const [error, setError] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeFailed, setCloseFailed] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const signal = controller.signal;
    async function load() {
      try {
        const response = await fetch(path, { signal });
        if (!response.ok) throw new Error();
        setInfo(await response.json());
        const roster = await fetch(path + "/roster", { signal });
        if (!roster.ok) throw new Error();
        const result = await roster.json();
        if (signal.aborted) return;
        setData(result);
        setError(false);
        if (!result.active) return;
      } catch {
        if (signal.aborted) return;
        setError(true);
      }
      timer = setTimeout(load, 4000);
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, version]);
  async function close() {
    setClosing(true);
    setCloseFailed(false);
    try {
      const response = await fetch(path + "/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error();
      refresh((n) => n + 1);
    } catch {
      setCloseFailed(true);
    } finally {
      setClosing(false);
    }
  }
  return (
    <main className={styles.page} lang="ro">
      <div className={styles.panel}>
        <Link href="/orar">← Înapoi la orar</Link>
        {error && <p role="alert">Datele nu sunt disponibile. Se reîncearcă automat.</p>}
        {info && data ? (
          <>
            <h1>
              {info.course} · {info.group}
            </h1>
            <p>
              {new Date(info.starts_at).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })} ·{" "}
              {data.active ? "Activă până la " + time(info.expires_at) : "Sesiune închisă"}
            </p>
            {data.active && (
              <div className={styles.actions}>
                <Link className={styles.action} href={"/prezenta/" + id + "/proiectie"}>
                  Proiectează QR
                </Link>
                <button className={styles.close} disabled={closing} onClick={close}>
                  Închide sesiunea
                </button>
              </div>
            )}
            {closeFailed && <p role="alert">Închiderea a eșuat. Încearcă din nou.</p>}
            <h2>
              {data.rows.filter((r) => r.status).length} / {data.rows.length} prezenți
            </h2>
            <p>Din care {data.rows.filter((r) => r.status === "late").length} cu întârziere</p>
            <ul className={styles.list}>
              {data.rows.map((r, i) => (
                <li key={i}>
                  <span>{r.name}</span>
                  {r.checked_in_at ? (
                    <strong>
                      {time(r.checked_in_at)} · {r.status === "late" ? "Întârziat" : "Prezent"}
                    </strong>
                  ) : (
                    <span>Neînregistrat</span>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          !error && <p>Se încarcă…</p>
        )}
      </div>
    </main>
  );
}
