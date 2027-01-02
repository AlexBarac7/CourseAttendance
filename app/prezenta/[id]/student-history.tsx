import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, X } from "lucide-react";
import type { InstructorHistory } from "../../attendance/history";
import { reasons, statuses } from "../../attendance/correction";
import styles from "./student-history.module.css";

type Meeting = InstructorHistory["meetings"][number];
type Session = Meeting["sessions"][number];
const labels = { ...statuses, clarification: "În curs de clarificare", open: "Sesiune activă", unregistered: "Neînregistrat", excused: "Absență motivată" };
const decisions = {
  confirm: "Suspiciune confirmată",
  dismiss: "Suspiciune respinsă",
  defer: "Verificare amânată",
};
const date = (v: string) =>
  new Date(v).toLocaleDateString("ro-RO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Bucharest",
  });
const time = (v: string) =>
  new Date(v).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bucharest" });

function verdict(s: Session) {
  const r = s.review;
  if (!r) return null;
  if (r.reopened && r.history.at(-1)?.outcome !== "defer") return "Caz redeschis";
  const last = r.history.at(-1);
  if (!r.total && !last) return null;
  return last ? decisions[last.outcome] : r.pending ? "De verificat" : "Observații";
}

function SessionDetails({
  session: s,
  current,
  repeated,
}: {
  session: Session;
  current: string;
  repeated: boolean;
}) {
  const review = s.review;
  return (
    <section className={styles.session}>
      <strong>
        Sesiunea de la {time(s.opened)} ·{" "}
        {repeated && s.implicitAbsence ? "Fără înregistrare în această sesiune" : labels[s.status]}
      </strong>
      {s.checked && <p>Prezență înregistrată la {time(s.checked)}</p>}
      {s.status === "unregistered" && <p>Studentul a intrat în grupă după încheierea sesiunii.</p>}
      {review?.awaitingSync && <p>În așteptarea sincronizării · Scor provizoriu</p>}
      {review?.limited && <p>Informații limitate</p>}
      {review && !review.resolved && review.total > 0 && (
        <>
          <strong>
            {verdict(s)} · {review.total}/100
          </strong>
          {review.observations.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </>
      )}
      {review?.history.map((item, i) => (
        <div key={i} className={styles.event}>
          <strong>
            {decisions[item.outcome]} · {item.score}/100
          </strong>
          <span>
            {date(item.at)}, {time(item.at)}
          </span>
          {item.awaitingSync && <p>Scor provizoriu la momentul deciziei · În așteptarea sincronizării</p>}
          {item.limited && <p>Informații limitate la momentul deciziei</p>}
          {item.reason && <p>Motiv · {item.reason}</p>}
          {item.note && <p>Notă internă · {item.note}</p>}
          {item.observations.length > 0 && (
            <details>
              <summary>Observațiile de atunci</summary>
              {item.observations.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </details>
          )}
        </div>
      ))}
      {s.corrections.map((c, i) => (
        <div key={i} className={styles.event}>
          <strong>
            Modificare · {labels[c.previous]} → {labels[c.status]}
          </strong>
          <span>
            {date(c.at)}, {time(c.at)}
          </span>
          <p>{reasons[c.reason]}</p>
          {c.note && <p>Notă internă · {c.note}</p>}
        </div>
      ))}
      {current.endsWith("/" + s.id) ? (
        <span>Sesiunea curentă</span>
      ) : (
        <a href={"/prezenta/" + s.id}>
          Deschide sesiunea <ArrowUpRight size={16} aria-hidden />
        </a>
      )}
    </section>
  );
}

function HistoryContent({ history: h, path }: { history: InstructorHistory; path: string }) {
  const [filter, setFilter] = useState("Toate");
  const { totals: t, limit } = h;
  const stats = [
    ["Prezențe", (t.present + t.excused) + " / " + t.total],
    ["Motivate", t.excused],
    ["Întârzieri", t.late],
    ["Absențe", t.absent],
  ];
  if (h.enabled) stats.push(["De verificat", t.pending]);
  const filters = [
    { label: "Toate", items: h.meetings },
    { label: "Absențe", items: h.meetings.filter((m) => m.status === "absent") },
    { label: "Întârzieri", items: h.meetings.filter((m) => m.status === "late") },
  ];
  if (h.enabled)
    filters.push({
      label: "Cazuri semnalate",
      items: h.meetings.filter((m) => m.sessions.some((s) => s.review?.total || s.review?.history.length)),
    });
  const visible = filters.find((f) => f.label === filter)!.items;
  const remaining = limit ? limit.allowed - t.absent : null;
  return (
    <>
      <div>
        <h2>{h.name}</h2>
        <p>
          {h.course} · Grupa {h.group}
        </p>
        {limit && (
          <p>
            {date(limit.start)} – {date(limit.end)}
          </p>
        )}
      </div>
      <div>
        <dl className={styles.totals}>
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.hint}>
          Întârzierile și absențele motivate sunt incluse în prezențe. Fiecare întâlnire se numără o singură dată.
        </p>
        {h.meetings.some((m) => m.status === "clarification" || m.status === "unregistered" || m.status === "open") && (
          <p className={styles.hint}>Întâlnirile fără rezultat încă nu intră în total.</p>
        )}
      </div>
      {limit && remaining !== null && (
        <p
          className={styles.limit}
          data-level={remaining === 1 && limit.allowed === 1 ? 2 : Math.min(remaining, 2)}
        >
          <strong>
            {remaining < 0
              ? "Limită depășită"
              : remaining === 0
                ? "Limită atinsă"
                : remaining === 1 && limit.allowed > 1
                  ? "Atenție"
                  : "Situație bună"}
          </strong>
          {" · "}Absențe {t.absent} din {limit.allowed}
        </p>
      )}
      <div>
        <h3>Întâlniri</h3>
        <div role="group" aria-label="Filtre istoric" className={styles.filters}>
          {filters.map((f) => (
            <button key={f.label} aria-pressed={filter === f.label} onClick={() => setFilter(f.label)}>
              {f.label} ({f.items.length})
            </button>
          ))}
        </div>
      </div>
      <div>
        {!visible.length && <p role="status">Nu există întâlniri pentru acest filtru.</p>}
        {visible.map((m) => (
          <details key={m.id} className={styles.meeting}>
            <summary>
              <span>
                {date(m.startsAt)} · {time(m.startsAt)}
              </span>
              <strong data-status={m.status}>{labels[m.status]}</strong>
              <ChevronDown size={18} aria-hidden />
              {m.sessions.length > 1 && <small>{m.sessions.length} sesiuni</small>}
              {m.sessions.some((s) => s.review?.awaitingSync) && <small>Scor provizoriu</small>}
              {Array.from(new Set(m.sessions.map(verdict))).map((v) => v && <small key={v}>{v}</small>)}
            </summary>
            {m.sessions.map((session) => (
              <SessionDetails key={session.id} session={session} current={path} repeated={m.sessions.length > 1} />
            ))}
          </details>
        ))}
      </div>
    </>
  );
}

export function StudentHistory({
  path,
  studentKey,
  close,
}: {
  path: string;
  studentKey: string;
  close: () => void;
}) {
  const [history, setHistory] = useState<InstructorHistory>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(path + "/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: studentKey }),
          signal: controller.signal,
        });
        if (res.status === 403) {
          setError("Accesul nu mai este disponibil. Reîncarcă lista de prezențe.");
          return;
        }
        if (!res.ok) throw new Error();
        setHistory(await res.json());
      } catch {
        if (!controller.signal.aborted) setError("Istoricul nu a putut fi încărcat.");
      }
    }
    void load();
    return () => controller.abort();
  }, [path, studentKey, attempt]);
  return (
    <HistoryDrawer close={close}>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button
              onClick={() => {
                setError("");
                retry((n) => n + 1);
              }}
            >
              Încearcă din nou
            </button>
          </>
        ) : history ? (
          <HistoryContent history={history} path={path} />
        ) : (
          <p role="status">Se încarcă istoricul…</p>
        )}
    </HistoryDrawer>
  );
}

export function HistoryDrawer({ close, children }: { close: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-label="Istoricul studentului" className={styles.drawer} onClose={close}>
      <header>
        <strong>Istoricul studentului</strong>
        <button aria-label="Închide istoricul" onClick={() => dialog.current?.close()}>
          <X size={18} aria-hidden /> Închide
        </button>
      </header>
      <div className={styles.body}>
        {children}
      </div>
    </dialog>
  );
}
