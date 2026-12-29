import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Review } from "../../attendance/review";
import { labels, locationPoints } from "../../attendance/scoring";
import { Button } from "../../components/ui/button";
import { Table } from "../../components/ui/table";
import { AttendanceStatus } from "../../components/ui/attendance-status";
import styles from "../../attendance/attendance.module.css";
import { AttendanceCorrection } from "./attendance-correction";
import { countsAsPresent, type Correction } from "../../attendance/correction";

type Row = {
  key: string;
  version: string;
  unregistered: boolean;
  corrections: Correction[];
  name: string;
  status: "late" | "present" | "absent" | null;
  checked_in_at: string | null;
  review?: Review;
};
export type Roster = { rows: Row[]; active: boolean; enabled: boolean; context?: string[] };
const outcomes: Record<string, string> = {
  accepted: "Prezență înregistrată",
  duplicate: "Cerere duplicată",
  stale_code: "Cod expirat",
  invalid_code: "Cod invalid",
  rate_limited: "Limită de încercări",
  session_closed: "Sesiune închisă",
  session_expired: "Sesiune expirată",
  confirm: "Suspiciune confirmată",
  dismiss: "Suspiciune respinsă",
  defer: "Verificare amânată",
};
const clock = new Intl.DateTimeFormat("ro-RO", { timeStyle: "medium", timeZone: "Europe/Bucharest" });
const time = (at: string) => clock.format(new Date(at));
const present = (row: Row) => countsAsPresent(row.status);

type Props = { path: string; refresh: () => void };
function Decision({ review, path, refresh }: Props & { review: Review }) {
  const [outcome, setOutcome] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setSaving(true);
        try {
          const result = await fetch(path + "/review", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              outcome,
              token: review.token,
              reason: form.get("reason") ?? "",
              note: form.get("note"),
              falsePositives: form.getAll("signal"),
            }),
          });
          if (result.status === 409) {
            setError("Datele s-au schimbat. Verifică din nou observațiile.");
            refresh();
          } else if (!result.ok) throw new Error();
          else refresh();
        } catch {
          setError("Decizia nu a putut fi salvată. Verifică datele și reîncearcă.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <label>
        Decizie
        <select value={outcome} required onChange={(event) => setOutcome(event.target.value)}>
          <option value="">Alege o acțiune</option>
          <option value="defer">Amână verificarea</option>
          <option value="dismiss">Respinge suspiciunea</option>
          <option value="confirm">Confirmă suspiciunea și înregistrează absența</option>
        </select>
      </label>
      {outcome === "dismiss" && (
        <fieldset>
          <legend>Observații fals pozitive</legend>
          {review.contributions
            .filter((c) => c.points)
            .map((c) => (
              <label key={c.key}>
                <input type="checkbox" name="signal" value={c.key} defaultChecked />
                {labels[c.key]}
              </label>
            ))}
          <small>Debifarea unei observații nu confirmă frauda.</small>
        </fieldset>
      )}
      {outcome && outcome !== "defer" && (
        <label>
          {outcome === "confirm" ? "Motivul absenței, vizibil studentului" : "Motivul respingerii"}
          <input name="reason" required pattern=".*\S.*" />
        </label>
      )}
      <label>
        Notă internă (opțional)
        <input name="note" />
      </label>
      {error && <p role="alert">{error}</p>}
      <Button disabled={!outcome || saving}>
        {outcome === "confirm" ? "Înregistrează absența" : "Salvează decizia"}
      </Button>
    </form>
  );
}

function Details({ review: r, ...props }: Props & { review: Review }) {
  const success = r.timeline.find((item) => item.outcome === "accepted");
  const failure = r.timeline.find((item) => ["invalid_code", "stale_code"].includes(item.outcome));
  return (
    <div className={styles.review}>
      <strong>
        {r.awaitingSync && "Scor provizoriu · "}
        {r.total} / 100 · {r.band.label} ({r.band.range})
      </strong>
      {r.limited && <small>Informații limitate</small>}
      {!r.contributions.some((c) => c.points) && (
        <p>
          {r.limited || r.awaitingSync
            ? "Nu au fost detectate semnale în datele disponibile."
            : "Nu au fost detectate semnale de suspiciune."}
        </p>
      )}
      {r.reopened && (
        <p>
          Informații noi după respingerea din{" "}
          {new Date(r.history.findLast((d) => d.outcome === "dismiss")!.at).toLocaleString("ro-RO", {
            timeZone: "Europe/Bucharest",
          })}
          . Doar observațiile noi contribuie la scor.
        </p>
      )}
      {r.contributions.map((c) => (
        <div key={c.key}>
          {r.reopened && c.points > 0 && <strong>Nou · </strong>}
          {labels[c.key]} ·{" "}
          {c.points
            ? "+" + c.points
            : c.key in locationPoints && !locationPoints[c.key as keyof typeof locationPoints]
              ? "0"
              : "0, analizat anterior"}
        </div>
      ))}
      {r.raw > 100 && <p>Totalul de {r.raw} puncte este plafonat la 100.</p>}
      {r.observations.map((text) => (
        <p key={text}>{text}</p>
      ))}
      {failure &&
        (success && success.at > failure.at ? (
          <p>Studentul și-a confirmat ulterior prezența cu un cod valid, la {time(success.at)}.</p>
        ) : (
          !success && <p>Nu apare o confirmare ulterioară cu un cod valid.</p>
        ))}
      <details>
        <summary>Cum a identificat aplicația această situație?</summary>
        <p>
          Fiecare semnal individual contează o singură dată în sesiune. Contextul rețelei și informațiile lipsă
          adaugă zero puncte. Scorul stabilește ordinea verificărilor și nu modifică prezența.
        </p>
        {r.rates.map((rate) => (
          <p key={rate.key}>
            Rata rezultatelor fals pozitive · {labels[rate.key]} · {rate.label}
          </p>
        ))}
        <p>
          Încercările automate repetate nu cresc scorul. Trei trimiteri distincte cu cod invalid în 60 de secunde
          adaugă 15 puncte. Un cod de acum două rotații adaugă 10 puncte.
        </p>
        <p>
          Un profil de browser comun adaugă 40 de puncte. O diferență de cel mult o secundă între înregistrările
          din acel profil adaugă încă 20. Întârzierile de rețea pot apropia momentele înregistrate.
        </p>
        {r.timeline.map((item, i) => (
          <p key={i}>
            {time(item.at)} · {outcomes[item.outcome]}
          </p>
        ))}
      </details>
      {r.history.map((item, i) => (
        <details key={i}>
          <summary>
            {time(item.at)} · {outcomes[item.outcome]} · {item.snapshot.total}/100
            {item.snapshot.awaitingSync && " · Scor provizoriu"}
          </summary>
          <p>{item.reason}</p>
          {item.note && <p>Notă internă · {item.note}</p>}
          {item.snapshot.observations.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {item.falsePositives.map((key) => (
            <p key={key}>Fals pozitiv · {labels[key]}</p>
          ))}
        </details>
      ))}
      {!r.resolved && r.total > 0 && <Decision key={r.token} review={r} {...props} />}
    </div>
  );
}

function Student({ row, data, ...props }: Props & { row: Row; data: Roster }) {
  const [open, setOpen] = useState(false);
  const { review, status } = row;
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <>
      <tr>
        <td>
          {row.version ? (
            <button aria-expanded={open} aria-label={"Detalii pentru " + row.name} onClick={() => setOpen(!open)}>
              <Icon size={16} aria-hidden /> {row.name}
            </button>
          ) : (
            row.name
          )}
        </td>
        <td>{row.checked_in_at ? time(row.checked_in_at) : "—"}</td>
        <td>
          <AttendanceStatus status={status === "absent" ? null : status}>
            {present(row)
              ? status === "late"
                ? "Întârziat"
                : "Prezent"
              : row.unregistered || (!status && data.active)
                ? "Neînregistrat"
                : "Absent"}
          </AttendanceStatus>
        </td>
        {data.enabled && (
          <td>
            {review ? (
              <>
                <span className={styles.priority} data-band={review.band.index}>
                  {review.total} · {review.band.label}
                </span>
                {review.awaitingSync && <small>În așteptarea sincronizării · Scor provizoriu</small>}
                {review.limited && <small>Informații limitate</small>}
                {review.resolved || review.history.at(-1)?.outcome === "defer" ? (
                  <small>{outcomes[review.history.at(-1)!.outcome]}</small>
                ) : (
                  review.reopened && <small>Redeschis</small>
                )}
              </>
            ) : (
              "Indisponibil"
            )}
          </td>
        )}
      </tr>
      {open && (
        <tr>
          <td colSpan={data.enabled ? 4 : 3}>
            <AttendanceCorrection key={row.version} row={row} active={data.active} {...props} />
            {review && <Details review={review} {...props} />}
          </td>
        </tr>
      )}
    </>
  );
}

export function ReviewRoster({ data, ...props }: Props & { data: Roster }) {
  const [filter, setFilter] = useState("Toți");
  const filters = [
    { label: "Toți", rows: data.rows },
    { label: "Prezenți", rows: data.rows.filter(present) },
    {
      label: data.active ? "Neînregistrați" : "Absenți",
      rows: data.rows.filter((row) => !present(row) && !row.unregistered && (!data.active || !row.status)),
    },
  ];
  const unresolved = data.rows.filter((row) => row.unregistered);
  if (!data.active && unresolved.length) filters.push({ label: "Neînregistrați", rows: unresolved });
  if (data.enabled) filters.push({ label: "De verificat", rows: data.rows.filter((row) => row.review?.pending) });
  const selected = filters.find((item) => item.label === filter) ?? filters[0];
  const rows = selected.rows;
  return (
    <>
      <h2>
        {filters[1].rows.length} / {data.rows.length - unresolved.length} prezenți
      </h2>
      <p>Din care {data.rows.filter((r) => r.status === "late").length} cu întârziere</p>
      {!data.enabled && <p>Verificările antifraudă nu sunt active pentru această sesiune.</p>}
      {data.context?.map((message, i) => (
        <p key={i}>Contextul sesiunii · 0 puncte individuale. {message}</p>
      ))}
      <div className={styles.filters} role="group" aria-label="Filtre">
        {filters.map(({ label, rows }, i) => (
          <button key={i} aria-pressed={label === selected.label} onClick={() => setFilter(label)}>
            {label} ({rows.length})
          </button>
        ))}
      </div>
      <div className={styles.roster}>
        <Table
          label="Prezențe"
          columns={["Student", "Ora", "Stare", ...(data.enabled ? ["Prioritate de verificare"] : [])]}
        >
          {rows.map((row, i) => (
            <Student key={row.key ?? row.name + i} row={row} data={data} {...props} />
          ))}
        </Table>
        {!rows.length && <p>Nu există studenți pentru acest filtru.</p>}
      </div>
    </>
  );
}
