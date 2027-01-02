"use client";

import { useEffect, useState } from "react";
import { readLabs, type Lab } from "../attendance/local-store";
const time = new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", timeStyle: "short" });

export default function OfflinePage() {
  const [labs, setLabs] = useState<Lab[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    readLabs().then(items => {
      setLabs(items);
    }).catch(() => setError(true));
  }, []);

  return (
    <main lang="ro" style={{ maxWidth: "46rem", margin: "auto", padding: "1.5rem" }}>
      <h1>Orar offline</h1>
      {error && <p role="alert">Datele locale nu sunt disponibile. Reconectează-te la internet.</p>}
      {!labs && !error && <p>Se încarcă laboratoarele…</p>}
      {labs?.length === 0 && <p>Nu ai laboratoare pregătite pentru astăzi.</p>}
      {labs?.map(lab => (
        <details key={lab.meeting} style={{ background: "white", padding: "1rem", marginBlock: "1rem" }}>
          <summary><span>{lab.course}</span> · {lab.group} · {time.format(new Date(lab.startsAt))}</summary>
          <ul>{lab.roster?.map(member => <li key={member.key}>{member.name}</li>)}</ul>
        </details>
      ))}
      <a href="/orar">Reîncarcă orarul</a>
    </main>
  );
}
