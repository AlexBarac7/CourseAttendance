import { useState } from "react";
import { correctionStatus, reasons, statuses, type Status, type Correction } from "../../attendance/correction";
import { Button } from "../../components/ui/button";
import styles from "../../attendance/attendance.module.css";

type Props = {
  outcomeVersion?: string;
  excused?: boolean;
  path: string;
  refresh: () => void;
  row: { clarification?: boolean; evidence?: { opened: string; checked: string | null; status: Status | null; manual: boolean }[] | null; version: string; status: Status | null; corrections: Correction[]; unregistered: boolean };
  active: boolean;
};

export function AttendanceCorrection({ path, refresh, row, active, outcomeVersion, excused }: Props) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const current = correctionStatus(row.status, active, row.unregistered);
  return (
    <section className={styles.review}>
      {row.clarification && <div>
        <p>În curs de clarificare</p>
        {row.evidence?.map((source, index) => <p key={index}>
          {new Date(source.opened).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })} ·
          {source.manual ? " Manual" : " Scanare"} · {source.status ? statuses[source.status] : "Fără înregistrare"}
          {source.checked && " · " + new Date(source.checked).toLocaleTimeString("ro-RO", { timeZone: "Europe/Bucharest" })}
        </p>)}
      </div>}
      {row.unregistered && (
        <p>
          Studentul a fost adăugat în grupă după încheierea acestei sesiuni. Situația nu se contabilizează până la
          o decizie.
        </p>
      )}
      <details open={outcomeVersion ? true : undefined}>
        <summary>{row.clarification ? "Clarifică prezența" : outcomeVersion ? "Corecție" : "Modifică prezența"}</summary>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setSaving(true);
            setError("");
            try {
              const response = await fetch(path + "/correct", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  version: row.version,
                  outcomeVersion,
                  status: form.get("status"),
                  reason,
                  note: form.get("note"),
                }),
              });
              if (response.status === 409) {
                setError("Situația s-a schimbat. Verifică din nou prezența.");
                refresh();
              } else if (!response.ok) throw new Error();
              else refresh();
            } catch {
              setError("Modificarea nu a fost salvată. Verifică datele și reîncearcă.");
            } finally {
              setSaving(false);
            }
          }}
        >
          {outcomeVersion && <p>Stare anterioară: {row.clarification ? "În curs de clarificare" : excused ? "Absență motivată" :
            current === "unregistered" ? "Neînregistrat" : statuses[current]}</p>}
          <label>
            Stare nouă
            <select name="status" required defaultValue="">
              <option value="">Alege starea</option>
              {Object.entries(statuses)
                .filter(([key]) => row.clarification || key !== current)
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Motiv vizibil studentului
            <select required value={reason} onChange={(event) => setReason(event.target.value)}>
              <option value="">Alege motivul</option>
              {Object.entries(reasons).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Observații interne {reason === "other" ? "(obligatorii)" : "(opționale)"}
            <input
              name="note"
              required={reason === "other"}
              pattern={reason === "other" ? ".*\\S.*" : undefined}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button disabled={saving}>Salvează modificarea</Button>
        </form>
      </details>
      {row.corrections.length > 0 && (
        <div>
          <strong>Istoricul modificărilor</strong>
          {row.corrections.map((c, i) => (
            <p key={i}>
              {new Date(c.at).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })} ·{" "}
              {c.previous === "clarification" ? "În curs de clarificare" : c.previous === "unregistered" ? "Neînregistrat" : statuses[c.previous]} → {statuses[c.status]} ·{" "}
              {reasons[c.reason]}
              {c.note && " · " + c.note}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
