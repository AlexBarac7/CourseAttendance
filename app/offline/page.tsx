"use client";

import { useEffect, useState } from "react";
import { SyncStatus } from "../attendance/sync-status";
import { ManualAttendance } from "../attendance/manual";
import { reasons, statuses } from "../attendance/correction";
import { saveCorrection, readLabs, startLocal, type Lab } from "../attendance/local-store";
import { Projection } from "../attendance/projection";
import styles from "../attendance/attendance.module.css";

const time = new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", timeStyle: "short" });

export default function OfflinePage() {
  const [labs, setLabs] = useState<Lab[]>();
  const [session, setSession] = useState<string>();
  const [error, setError] = useState(false);

  useEffect(() => {
    readLabs().then(items => {
      const id = location.pathname.match(/^\/prezenta\/([^/]+)\/proiectie$/)?.[1];
      if (id) setSession(id);
      else setLabs(items);
    }).catch(() => setError(true));
  }, []);

  async function start(meeting: string, data: FormData) {
    try {
      const minutes = Number(data.get("minutes"));
      if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 2147483647) return;
      const lab = await startLocal(meeting, minutes);
      if (!lab) throw new Error();
      history.replaceState(null, "", "/prezenta/" + lab.session + "/proiectie");
      setSession(lab.session);
    } catch {
      setError(true);
    }
  }

  if (session) return <Projection id={session} offline />;
  return (
    <main lang="ro" style={{ maxWidth: "46rem", margin: "auto", padding: "1.5rem" }}>
      <h1>Orar offline</h1>
      <SyncStatus />
      {error && <p role="alert">Datele locale nu sunt disponibile. Reconectează-te la internet.</p>}
      {!labs && !error && <p>Se încarcă laboratoarele…</p>}
      {labs?.length === 0 && <p>Nu ai laboratoare pregătite pentru astăzi.</p>}
      {labs?.map(lab => (
        <details key={lab.meeting} style={{ background: "white", padding: "1rem", marginBlock: "1rem" }}>
          <summary><span>{lab.course}</span> · {lab.group} · {time.format(new Date(lab.startsAt))}</summary>
          {lab.closedAt ? <p>Sesiune închisă</p> : lab.openedAt !== undefined ? (
            <a href={"/prezenta/" + lab.session + "/proiectie"}>Proiectează QR</a>
          ) : (
            <form className={styles.actions} action={data => start(lab.meeting, data)}>
              <label>Durata (minute) <input name="minutes" type="number" defaultValue={30} min={1} required /></label>
              <button>Pornește prezența</button>
            </form>
          )}
          <ul>{lab.roster?.map(member => <li key={member.key}>
            {member.name} · {member.status ? statuses[member.status] : "Neînregistrat"}
            {lab.openedAt && <ManualAttendance save={async data => {
              await saveCorrection(lab, member.key, data);
              setLabs(await readLabs());
            }} />}
            {member.corrections?.map((change, index) => <p key={index}>
              {time.format(new Date(change.at))} · {change.previous === "clarification" ? "În curs de clarificare" : change.previous === "unregistered" ? "Neînregistrat" : statuses[change.previous]}
              {" → "}{statuses[change.status]} · {reasons[change.reason]} · {change.note}
            </p>)}
          </li>)}</ul>
        </details>
      ))}
      <a href="/orar">Reîncarcă orarul</a>
    </main>
  );
}
