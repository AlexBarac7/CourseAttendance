"use client";
import { use, useEffect, useState } from "react";
import { QrCode, Square } from "lucide-react";
import { Button } from "../../components/ui/button";
import { ReviewRoster, type Roster } from "./review-details";
import { SyncStatus } from "../../attendance/sync-status";
import { closeLocal, prepareActive } from "../../attendance/local-store";

import ui from "../../components/ui/ui.module.css";
import Link from "next/link";
import styles from "../../attendance/attendance.module.css";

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
  const [data, setData] = useState<Roster>();
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const [closeFailed, setCloseFailed] = useState(false);
  const [version, refresh] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const signal = controller.signal;
    let prepared = false;
    function accessible(response: Response) {
      if (response.status === 403) {
        setData(undefined);
        setError("Nu mai ai acces la această sesiune. Revino la orar pentru a vedea cursurile disponibile.");
        return false;
      }
      if (!response.ok) throw new Error();
      return true;
    }
    async function load() {
      try {
        const response = await fetch(path, { signal });
        if (signal.aborted || !accessible(response)) return;
        setInfo(await response.json());
        const roster = await fetch(path + "/roster", { signal });
        if (signal.aborted || !accessible(roster)) return;
        const result: Roster = await roster.json();
        if (signal.aborted) return;
        setData(result);
        if (result.active && !prepared) {
          prepared = true;
          void prepareActive(id, signal).catch(() => { prepared = false; });
        }
        setError("");
        if (!result.active && !result.rows.some((row) => row.review?.awaitingSync)) return;
      } catch {
        if (signal.aborted) return;
        setData(undefined);
        setError("Datele nu sunt disponibile. Se reîncearcă automat.");
      }
      timer = setTimeout(load, 4000);
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, path, version]);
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
      await closeLocal(id, undefined, true).catch(() => {});
      refresh((n) => n + 1);
    } catch {
      setCloseFailed(true);
    } finally {
      setClosing(false);
    }
  }
  return (
    <>
      <SyncStatus refresh={() => refresh(n => n + 1)} />
      <Link href="/orar">← Înapoi la orar</Link>
      {error && <p role="alert">{error}</p>}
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
              <Link className={ui.primary} href={"/prezenta/" + id + "/proiectie"}>
                <QrCode size={18} /> Proiectează QR
              </Link>
              <Button variant="secondary" disabled={closing} onClick={close}>
                <Square size={16} /> Închide sesiunea
              </Button>
            </div>
          )}
          {closeFailed && <p role="alert">Închiderea a eșuat. Încearcă din nou.</p>}
          <section className={ui.panel}>
            <ReviewRoster data={data} path={path} refresh={() => refresh(n => n+1)} />
          </section>
        </>
      ) : (
        !error && <p>Se încarcă…</p>
      )}
    </>
  );
}
