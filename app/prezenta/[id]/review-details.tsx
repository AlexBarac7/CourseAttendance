import { useEffect, useRef, useState } from "react";
import { StudentHistory } from "./student-history";
import { ArrowRight, ChevronDown, ChevronRight, History, Search, X } from "lucide-react";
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
  clarification?: boolean;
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
const searchable = (text: string) => text.toLocaleLowerCase("ro-RO").normalize("NFD").replace(/\p{M}/gu, "");
const present = (row: Row) => countsAsPresent(row.status);

type Props = { path: string; refresh: () => void };
type ReviewProps = Props & { report: (message: string, saved?: boolean) => void };
function Decision({ review, path, refresh, report }: ReviewProps & { review: Review }) {
  const [outcome, setOutcome] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className={styles.decision}
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setSaving(true);
        setError("");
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
          if (result.status === 403) {
            refresh();
          } else if (result.status === 409) {
            report("Decizia nu a fost salvată. Datele s-au schimbat. Verifică din nou observațiile.");
            refresh();
          } else if (!result.ok) throw new Error();
          else {
            report(
              outcome === "confirm"
                ? "Absența a fost înregistrată."
                : outcome === "dismiss"
                  ? "Suspiciunea a fost respinsă. Prezența a rămas neschimbată."
                  : "Verificarea a fost amânată. Prezența a rămas neschimbată.",
              true,
            );
            refresh();
          }
        } catch {
          setError("Decizia nu a putut fi salvată. Verifică datele și reîncearcă.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <label>
        Decizie
        <select disabled={saving} value={outcome} required onChange={(event) => setOutcome(event.target.value)}>
          <option value="">Alege o acțiune</option>
          <option value="defer">Amână verificarea</option>
          <option value="dismiss">Respinge suspiciunea</option>
          <option value="confirm">Confirmă suspiciunea</option>
        </select>
      </label>
      <p className={styles.guidance} aria-live="polite">
        {outcome === "confirm"
          ? "Vei marca studentul absent. Studentul va vedea motivul absenței."
          : outcome === "dismiss"
            ? "Prezența rămâne neschimbată. Studentul nu va vedea motivul respingerii."
            : outcome === "defer"
              ? "Poți reveni mai târziu. Prezența rămâne neschimbată."
              : "Scorul te ajută să alegi ce verifici mai întâi. Nu schimbă automat prezența."}
      </p>
      {outcome === "dismiss" && (
        <fieldset>
          <legend>Ce observații au o explicație legitimă?</legend>
          <p>Păstrează bifate doar observațiile pe care le consideri alarme false.</p>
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
        <label key={outcome}>
          {outcome === "confirm" ? "Motivul absenței, vizibil studentului" : "Motivul respingerii"}
          <input autoComplete="off" name="reason" required pattern=".*\S.*" />
        </label>
      )}
      {outcome && (
        <label>
          Notă internă (opțional) · Nu este vizibilă studentului
          <input name="note" />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <Button disabled={!outcome || saving}>
        {saving ? "Se salvează…" : outcome === "confirm" ? "Înregistrează absența" : "Salvează decizia"}
      </Button>
    </form>
  );
}

function Details({ review: r, ...props }: ReviewProps & { review: Review }) {
  const success = r.timeline.find((item) => item.outcome === "accepted");
  const failures = r.timeline.filter((item) => ["invalid_code", "stale_code"].includes(item.outcome));
  return (
    <div className={styles.review}>
      <strong>
        Prioritate de verificare · {r.awaitingSync && "Scor provizoriu · "}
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
      {failures.length > 0 && (
        <p>
          {!success
            ? "Nu apare o confirmare ulterioară cu un cod valid."
            : failures[0].at < success.at && failures.at(-1)!.at > success.at
              ? "Au existat încercări nereușite înainte și după confirmarea prezenței la " + time(success.at) + "."
              : failures[0].at < success.at
                ? "Studentul și-a confirmat ulterior prezența cu un cod valid, la " + time(success.at) + "."
                : failures[0].at > success.at
                  ? "Prezența era deja confirmată la " + time(success.at) + " înainte de încercările nereușite."
                  : "Prezența a fost confirmată la " + time(success.at) + "."}
        </p>
      )}
      <details>
        <summary>Cum a identificat aplicația această situație?</summary>
        <p>
          Fiecare semnal individual contează o singură dată în sesiune. Contextul rețelei și informațiile lipsă
          adaugă zero puncte. Scorul stabilește ordinea verificărilor și nu modifică prezența.
        </p>
        {r.technical?.map((text) => (
          <p key={text}>{text}</p>
        ))}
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
        {r.timeline.length > 0 && <strong>Încercări în ordine cronologică</strong>}
        {r.timeline.map((item, i) => (
          <p key={i}>
            {time(item.at)} · {outcomes[item.outcome]}
          </p>
        ))}
      </details>
      {r.history.length > 0 && <strong>Decizii anterioare</strong>}
      {r.history.map((item, i) => (
        <details key={i}>
          <summary>
            {time(item.at)} · {outcomes[item.outcome]} · {item.snapshot.total}/100
            {item.snapshot.awaitingSync && " · Scor provizoriu"}
            {item.snapshot.limited && " · Informații limitate"}
          </summary>
          {item.reason && <p>{item.reason}</p>}
          {item.note && <p>Notă internă · {item.note}</p>}
          {item.snapshot.observations.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {!!item.snapshot.technical?.length && (
            <details>
              <summary>Detalii tehnice la momentul deciziei</summary>
              {item.snapshot.technical.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </details>
          )}
          {item.falsePositives.map((key) => (
            <p key={key}>Fals pozitiv · {labels[key]}</p>
          ))}
        </details>
      ))}
      {!r.resolved && r.total > 0 && <Decision key={r.token} review={r} {...props} />}
    </div>
  );
}

function Student({
  row,
  data,
  open,
  toggle,
  ...props
}: ReviewProps & { row: Row; data: Roster; open: boolean; toggle: () => void }) {
  const { review, status } = row;
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <>
      <tr>
        <td>
          {row.version ? (
            <>
              <button
                id={"details-" + row.key}
                aria-expanded={open}
                aria-label={"Detalii pentru " + row.name}
                onClick={toggle}
              >
                <span>{row.name}</span>
                <span className={styles.expand}>
                  <Icon size={16} aria-hidden /> {open ? "Ascunde detaliile" : "Vezi detalii"}
                </span>
              </button>
              <a
                className={styles.historyLink}
                href={"#istoric-" + row.key}
                aria-haspopup="dialog"
                aria-label={"Istoricul studentului " + row.name}
              >
                <History size={16} aria-hidden /> Istoricul studentului
              </a>
            </>
          ) : (
            row.name
          )}
        </td>
        <td>{row.checked_in_at ? time(row.checked_in_at) : "—"}</td>
        <td>
          <AttendanceStatus status={status === "absent" ? null : status}>
            {row.clarification ? "În curs de clarificare" : present(row)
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
            {review && <Details review={review} {...props} />}
            <AttendanceCorrection key={row.version} row={row} active={data.active} {...props} />
          </td>
        </tr>
      )}
    </>
  );
}

export function ReviewRoster({ data, ...props }: Props & { data: Roster }) {
  const [filter, setFilter] = useState("Toți");
  const [historyKey, setHistoryKey] = useState("");
  useEffect(() => {
    function readHash() {
      setHistoryKey(location.hash.startsWith("#istoric-") ? location.hash.slice(9) : "");
    }
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  function closeHistory() {
    window.history.replaceState(window.history.state, "", location.pathname + location.search);
    setHistoryKey("");
  }
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const words = searchable(query).trim().split(/\s+/);
  const matches = (row: Row) => {
    if (!words[0]) return true;
    const name = searchable(row.name);
    return words.every((word) => name.includes(word));
  };
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  function toggle(key: string) {
    setExpanded((current) => {
      const copy = new Set(current);
      if (!copy.delete(key)) copy.add(key);
      return copy;
    });
  }
  const [message, setMessage] = useState("");
  const [afterSave, setAfterSave] = useState<{ key: string; next?: string }>();
  const feedback = useRef<HTMLParagraphElement>(null);
  const pending = data.rows.filter((row) => row.review?.pending).sort((a, b) => b.review!.total - a.review!.total);
  const queue = pending.filter(matches);
  function report(message: string, key?: string) {
    setMessage(message);
    const index = queue.findIndex((row) => row.key === key);
    setAfterSave(key ? { key, next: queue[index + 1]?.key } : undefined);
    requestAnimationFrame(() => feedback.current?.focus());
  }
  const next =
    afterSave &&
    message &&
    (queue.find((row) => row.key === afterSave.next) ?? queue.find((row) => row.key !== afterSave.key));
  function openNext(key: string) {
    setMessage("");
    setFilter("De verificat");
    setExpanded((current) => new Set(current).add(key));
    requestAnimationFrame(() => {
      const button = document.getElementById("details-" + key);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: "start" });
    });
  }
  function changeQuery(value: string) {
    setQuery(value);
    setMessage("");
  }
  const filters = [
    { label: "Toți", rows: data.rows },
    { label: "Prezenți", rows: data.rows.filter(present) },
    {
      label: data.active ? "Neînregistrați" : "Absenți",
      rows: data.rows.filter((row) => !present(row) && !row.clarification && !row.unregistered && (!data.active || !row.status)),
    },
  ];
  const unresolved = data.rows.filter((row) => row.unregistered);
  if (!data.active && unresolved.length) filters.push({ label: "Neînregistrați", rows: unresolved });
  const disputed = data.rows.filter(row => row.clarification);
  if (disputed.length) filters.push({ label: "În curs de clarificare", rows: disputed });
  if (data.enabled) filters.push({ label: "De verificat", rows: pending });
  const selected = filters.find((item) => item.label === filter) ?? filters[0];
  const rows = selected.rows.filter(matches);
  return (
    <>
      {historyKey && data.rows.some((row) => row.key === historyKey) && (
        <StudentHistory key={historyKey} studentKey={historyKey} path={props.path} close={closeHistory} />
      )}
      <h2>
        {filters[1].rows.length} / {data.rows.length - unresolved.length - disputed.length} prezenți
      </h2>
      <p>Din care {data.rows.filter((r) => r.status === "late").length} cu întârziere</p>
      {!data.enabled && <p>Verificările antifraudă nu sunt active pentru această sesiune.</p>}
      {data.context?.map((message, i) => (
        <p key={i}>Contextul sesiunii · 0 puncte individuale. {message}</p>
      ))}
      <div>
        <div className={styles.search}>
          <Search size={18} aria-hidden />
          <input
            ref={search}
            type="search"
            aria-label="Caută student"
            placeholder="Caută student după nume"
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
          />
          {query && (
            <button
              aria-label="Șterge căutarea"
              onClick={() => {
                changeQuery("");
                search.current?.focus();
              }}
            >
              <X size={18} aria-hidden />
            </button>
          )}
        </div>
        <div className={styles.filters} role="group" aria-label="Filtre">
          {filters.map(({ label, rows }, i) => (
            <button
              key={i}
              aria-pressed={label === selected.label}
              onClick={() => {
                setMessage("");
                setFilter(label);
              }}
            >
              {label} ({rows.length})
            </button>
          ))}
        </div>
        {query.trim() ? (
          <p className={styles.guide} role="status">
            {rows.length} din {selected.rows.length} · {selected.label}
          </p>
        ) : (
          rows.length > 0 && (
            <p className={styles.guide}>
              {selected.label === "De verificat"
                ? "Cazurile cu scor mai mare apar primele. Deschide detaliile studentului și alege o decizie."
                : data.enabled
                  ? "Alege „De verificat” pentru cazurile care cer atenție. Apasă pe numele unui student pentru detalii."
                  : "Apasă pe numele unui student pentru a consulta sau modifica prezența."}
            </p>
          )
        )}
      </div>
      <p role="status" tabIndex={-1} ref={feedback} className={styles.feedback}>
        {message}
      </p>
      {next && (
        <button className={styles.nextCase} onClick={() => openNext(next.key)}>
          Următorul caz · {next.name} <ArrowRight size={18} aria-hidden />
        </button>
      )}
      <div className={styles.roster}>
        <Table
          label="Prezențe"
          columns={["Student", "Ora", "Stare", ...(data.enabled ? ["Prioritate de verificare"] : [])]}
        >
          {rows.map((row, i) => (
            <Student
              key={row.key ?? row.name + i}
              row={row}
              data={data}
              open={expanded.has(row.key)}
              toggle={() => toggle(row.key)}
              report={(text, saved) => report(text, saved ? row.key : undefined)}
              {...props}
            />
          ))}
        </Table>
        {!rows.length && (
          <p>
            {query.trim()
              ? "Niciun student nu corespunde căutării în acest filtru."
              : selected.label === "De verificat"
                ? "Nu mai sunt cazuri de verificat."
                : "Nu există studenți pentru acest filtru."}
          </p>
        )}
      </div>
    </>
  );
}
