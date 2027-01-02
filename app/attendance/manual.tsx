"use client";

import { useState } from "react";
import { reasons, statuses } from "./correction";

export function ManualAttendance({ save }: { save: (data: FormData) => Promise<void> }) {
  const [other, setOther] = useState(false);
  const [error, setError] = useState(false);
  return <form action={async data => {
    try {
      await save(data);
      setError(false);
      setOther(false);
    } catch {
      setError(true);
    }
  }}>
    <label>Prezență <select name="status" required defaultValue="">
      <option value="" disabled>Alege</option>
      {Object.entries(statuses).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select></label>
    <label>Motiv <select name="reason" required defaultValue="" onChange={event => setOther(event.target.value === "other")}>
      <option value="" disabled>Alege</option>
      {Object.entries(reasons).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select></label>
    <label>Note <textarea name="note" required={other} /></label>
    <button>Salvează</button>
    {error && <p role="alert">Modificarea nu a fost salvată. Verifică datele și încearcă din nou.</p>}
  </form>;
}
