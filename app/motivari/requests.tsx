"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { documentTypes, rejectionReasons, requestStatus } from "../excuses/model";
import ui from "../components/ui/ui.module.css";
import styles from "./requests.module.css";

type Item = {
  meeting_id: string; starts_at: string; status: "pending" | "approved" | "rejected" | "cancelled";
  reason: string | null; explanation: string; corrected?: boolean;
};
type Document = { id: string; name: string; type: string; size: number };
type RequestEntry = {
  id: string; course_id: string; course: string; student_name?: string; version: number; notes: string;
  items: Item[]; files: Document[];
  history: { version: number; action: string; at: string; notes: string; items: Item[]; files: Document[] }[];
};
type Absence = { meeting: string; course_id: string; starts_at: string };
type Data = { role: string; courses: { id: string; name: string }[]; absences: Absence[]; requests: RequestEntry[] };
type Attachment = { file?: File; document?: Document };
type Editor = { request?: RequestEntry; action: "create" | "edit" | "resubmit"; id: string };
const reasons: Record<string, string> = rejectionReasons;
const statuses = { pending: "În așteptare", approved: "Aprobată", rejected: "Respinsă", cancelled: "Anulată" };
const actions: Record<string, string> = { submit: "Cerere trimisă", edit: "Cerere modificată", resubmit: "Cerere retrimisă", cancel: "Anulare", decide: "Decizie" };
const date = new Intl.DateTimeFormat("ro-RO", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Bucharest" });
const accept = ".pdf,.jpg,.jpeg,.png,.heic,application/pdf,image/jpeg,image/png,image/heic";


function status(items: Item[]) {
  const count = (value: Item["status"]) => items.filter((item) => item.status === value).length;
  const approved = count("approved"), pending = count("pending"), cancelled = count("cancelled");
  const state = requestStatus(items.map(item => item.status));
  if (state === "partial") {
    return { state: "partial", text: `Aprobată parțial · ${approved} din ${items.length} absențe motivate${pending ? `, ${pending} în curs de verificare` : ""}${cancelled ? `, ${cancelled} solicitări anulate` : ""}` };
  }
  return { state, text: statuses[state] };
}

async function post(path: string, body: object) {
  const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || "Operațiunea nu a reușit. Reîncarcă lista și încearcă din nou."), { requestId: result.requestId });
  return result;
}

function Files({ files }: { files: Document[] }) {
  return <ul className={styles.items}>{files.map((file) => <li key={file.id}>
    <a href={`/api/excuses/documents/${file.id}`} target="_blank" rel="noreferrer">{file.name}</a>
  </li>)}</ul>;
}

function ItemDetails({ item }: { item: Item }) {
  return <>
    <strong>{date.format(new Date(item.starts_at))}</strong>
    <span className={styles.badge} data-state={item.status}>{statuses[item.status]}</span>
    {item.reason && <p>{reasons[item.reason] || item.reason}</p>}
    {item.explanation && <p className={styles.note}>{item.explanation}</p>}
    {item.corrected && <p>Prezența a fost corectată. Cererea și istoricul sunt păstrate, iar evaluarea nu poate suprascrie prezența.</p>}
  </>;
}

export function Excuses({ initialCourse, initialMeeting }: { initialCourse?: string; initialMeeting?: string }) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [existingRequest, setExistingRequest] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [course, setCourse] = useState(initialCourse || "");
  const [meetings, setMeetings] = useState<string[]>(initialMeeting ? [initialMeeting] : []);
  const [notes, setNotes] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const started = useRef(false);
  const form = useRef<HTMLFormElement>(null);

  async function refresh() {
    const response = await fetch("/api/excuses", { cache: "no-store" });
    if (!response.ok) throw new Error("Lista motivărilor nu este disponibilă. Încearcă din nou.");
    const next: Data = await response.json();
    setData(next);
    return next;
  }
  useEffect(() => {
    let active = true;
    fetch("/api/excuses", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Lista motivărilor nu este disponibilă. Încearcă din nou.");
      const next: Data = await response.json();
      if (!active) return;
      setData(next);
      if (!started.current && next.role === "student") {
        started.current = true;
        const existing = next.requests.find((request) => request.items.some((item) => item.meeting_id === initialMeeting && item.status !== "cancelled"));
        if (existing) {
          setExistingRequest(existing.id);
          setNotice("Absența are deja o cerere. O poți modifica sau retrimite din lista de mai jos.");
        } else {
          setEditor({ action: "create", id: crypto.randomUUID() });
          setMeetings(next.absences.some((entry) => entry.course_id === initialCourse && entry.meeting === initialMeeting) && initialMeeting ? [initialMeeting] : []);
        }
      }
    }).catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [initialCourse, initialMeeting]);

  function begin(action: Editor["action"], request?: RequestEntry) {
    setEditor({ action, request, id: request?.id || crypto.randomUUID() });
    setCourse(request?.course_id || "");
    setMeetings(request?.items.filter((item) => item.status === (action === "resubmit" ? "rejected" : "pending")).map((item) => item.meeting_id) || []);
    setNotes(request?.notes || "");
    setAttachments(request?.files.map((document) => ({ document })) || []);
    setError("");
    setExistingRequest(undefined);
    setTimeout(() => form.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  function addFiles(files: FileList | null) {
    if (!files) return;
    const selected = Array.from(files);
    if (attachments.length + selected.length > 3) { setError("Poți atașa cel mult trei documente."); return; }
    const prepared: Attachment[] = [];
    for (const file of selected) {
      // Some mobile browsers leave the HEIC MIME type empty.
      const type = file.type || (/\.heic$/i.test(file.name) ? "image/heic" : "");
      if (!documentTypes.includes(type) || !file.size || file.size > 10485760) {
        setError("Selectează PDF, JPEG, PNG sau HEIC, fiecare document de maximum 10 MB și cu un conținut nenul."); return;
      }
      prepared.push({ file: type === file.type ? file : new File([file], file.name, { type }) });
    }
    setAttachments([...attachments, ...prepared]);
    setError("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!editor || busy) return;
    if (!course || !meetings.length || !attachments.length) { setError("Selectează cursul, cel puțin o absență și între unul și trei documente."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const uploaded = [...attachments];
      for (let i = 0; i < uploaded.length; i++) {
        const entry = uploaded[i];
        if (entry.document || !entry.file) continue;
        const file = entry.file;
        const registration = await post("/api/excuses/uploads", { name: file.name, type: file.type, size: file.size });
        const response = await fetch(registration.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
        if (!response.ok) throw new Error("Încărcarea documentului a fost întreruptă. Poți încerca din nou.");
        uploaded[i] = { document: { id: registration.id, name: file.name, type: file.type, size: file.size } };
        setAttachments([...uploaded]);
      }
      const body = { meetings, notes, files: uploaded.map((entry) => entry.document!.id) };
      if (editor.action === "create") await post("/api/excuses", { ...body, id: editor.id, courseId: course });
      else await post(`/api/excuses/${editor.id}`, { ...body, action: editor.action, version: editor.request!.version });
      setEditor(undefined);
      setAttachments([]);
      setNotice("Cererea a fost salvată.");
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Cererea nu a putut fi salvată. Poți încerca din nou.");
      if (failure instanceof Error && "requestId" in failure && typeof failure.requestId === "string") setExistingRequest(failure.requestId);
    }
    finally { setBusy(false); }
  }

  async function mutate(request: RequestEntry, body: object) {
    setBusy(true); setError(""); setNotice("");
    try {
      await post(`/api/excuses/${request.id}`, { ...body, version: request.version });
      setNotice("Modificarea a fost salvată.");
      if (editor?.id === request.id) setEditor(undefined);
      await refresh();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Modificarea nu a putut fi salvată."); }
    finally { setBusy(false); }
  }
  function cancel(request: RequestEntry, selected: string[]) {
    if (window.confirm("Confirmi anularea absențelor selectate care sunt încă în așteptare? Deciziile anterioare vor fi păstrate.")) {
      void mutate(request, { action: "cancel", meetings: selected });
    }
  }

  const available: Absence[] = data ? [
    ...data.absences.filter((absence) => absence.course_id === course && !data.requests.some((request) =>
      request.id !== editor?.id && request.items.some((item) => item.meeting_id === absence.meeting && item.status !== "cancelled"))),
    ...(editor?.request?.items.filter((item) => item.status === (editor.action === "resubmit" ? "rejected" : "pending"))
      .map((item) => ({ meeting: item.meeting_id, course_id: course, starts_at: item.starts_at })) || []),
  ].filter((entry, index, entries) => entries.findIndex((other) => other.meeting === entry.meeting) === index)
    .filter((entry) => !editor?.request || editor.action !== "resubmit" || editor.request.items.some((item) => item.meeting_id === entry.meeting && item.status === "rejected"))
    .filter((entry) => !editor?.request?.items.some((item) => item.meeting_id === entry.meeting && item.status !== "pending" && editor.action === "edit")) : [];

  return <div className={styles.stack}>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {existingRequest && <a href={`#request-${existingRequest}`}>Deschide cererea existentă</a>}
    <div className={styles.actions}>
      <button className={ui.secondary} disabled={busy} onClick={() => { setError(""); void refresh().catch((failure) => setError(failure.message)); }}>Reîncarcă lista</button>
      {data?.role === "student" && !editor && <button className={ui.primary} onClick={() => begin("create")}>Cerere nouă</button>}
    </div>
    {!data && !error && <p>Se încarcă motivările…</p>}
    {data?.role === "student" && editor && <form ref={form} onSubmit={submit} className={`${ui.panel} ${styles.form}`}>
      <h2>{editor.action === "create" ? "Cerere nouă" : editor.action === "edit" ? "Modifică cererea" : "Retrimite absențele respinse"}</h2>
      <label className={ui.field}>Curs<select value={course} disabled={busy || editor.action !== "create"} required onChange={(event) => { setCourse(event.target.value); setMeetings([]); }}>
        <option value="">Selectează cursul</option>{data.courses.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      <fieldset disabled={busy}><legend>Absențe</legend>
        {available.map((entry) => <label className={styles.check} key={entry.meeting}>
          <input type="checkbox" checked={meetings.includes(entry.meeting)} onChange={(event) => setMeetings(event.target.checked ? [...meetings, entry.meeting] : meetings.filter((id) => id !== entry.meeting))} />
          {date.format(new Date(entry.starts_at))}
        </label>)}
        {!available.length && <p>{course ? "Nu ai absențe disponibile pentru o cerere nouă. Consultă cererile existente mai jos." : "Selectează mai întâi cursul."}</p>}
      </fieldset>
      <label className={ui.field}>Observații (opțional)<textarea rows={3} value={notes} disabled={busy} onChange={(event) => setNotes(event.target.value)} /></label>
      <p>Între unul și trei documente, maximum 10 MB fiecare. PDF, JPEG, PNG sau HEIC.</p>
      <label className={ui.field}>Documente din galerie sau fișiere<input type="file" accept={accept} multiple disabled={busy} onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} /></label>
      <label className={ui.field}>Fotografiază documentul<input type="file" accept="image/jpeg,image/png,image/heic" capture="environment" disabled={busy} onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} /></label>
      <p>Dacă dispozitivul nu oferă camera, folosește selecția de fișiere.</p>
      <ul className={styles.items}>{attachments.map((entry, index) => <li key={entry.document?.id || index}><div className={styles.file}>
        <span>{entry.document?.name || entry.file?.name}</span>
        <button type="button" disabled={busy} onClick={() => setAttachments(attachments.filter((_, position) => position !== index))}>Elimină documentul {index + 1}</button>
      </div></li>)}</ul>
      <div className={styles.actions}>
        <button className={ui.primary} disabled={busy} type="submit">{busy ? "Se salvează…" : editor.action === "create" ? "Trimite cererea" : editor.action === "edit" ? "Salvează modificările" : "Retrimite cererea"}</button>
        <button className={ui.secondary} type="button" disabled={busy} onClick={() => setEditor(undefined)}>Închide formularul</button>
      </div>
    </form>}
    {data && !data.requests.length && <p>Nu există cereri de motivare.</p>}
    {data?.requests.map((request) => {
      const label = status(request.items);
      const pending = request.items.filter((item) => item.status === "pending");
      return <article key={request.id} id={`request-${request.id}`} data-request={request.id} className={`${ui.panel} ${styles.request}`}>
        <h2>{request.course}{data.role === "instructor" && request.student_name ? ` · ${request.student_name}` : ""}</h2>
        <span className={styles.badge} data-state={label.state}>{label.text}</span>
        {request.notes && <p className={styles.note}>{request.notes}</p>}
        <Files files={request.files} />
        <details><summary>Absențe și decizii</summary><ul className={styles.items}>{request.items.map((item) => <li key={item.meeting_id}>
          <ItemDetails item={item} />
          {data.role === "student" && item.status === "pending" && <button className={ui.secondary} disabled={busy} onClick={() => cancel(request, [item.meeting_id])}>Anulează această absență</button>}
        </li>)}</ul></details>
        {data.role === "student" && <div className={styles.actions}>
          {!!pending.length && <><button className={ui.secondary} disabled={busy} onClick={() => begin("edit", request)}>Modifică datele în așteptare</button><button className={ui.secondary} disabled={busy} onClick={() => cancel(request, pending.map((item) => item.meeting_id))}>Anulează datele în așteptare</button></>}
          {request.items.some((item) => item.status === "rejected") && <button className={ui.secondary} disabled={busy} onClick={() => begin("resubmit", request)}>Retrimite datele respinse</button>}
        </div>}
        {data.role === "instructor" && <Review request={request} busy={busy} onSave={(body) => mutate(request, body)} />}
        <details><summary>Istoricul cererii și documentelor</summary><div>{request.history.map((version) => <section key={version.version} className={styles.stack}>
          <h3>Versiunea {version.version} · {actions[version.action] || version.action} · {date.format(new Date(version.at))}</h3>
          {version.notes && <p className={styles.note}>{version.notes}</p>}
          <Files files={version.files} />
          <ul className={styles.items}>{version.items.map((item) => <li key={item.meeting_id}><ItemDetails item={item} /></li>)}</ul>
        </section>)}</div></details>
      </article>;
    })}
  </div>;
}

function Review({ request, busy, onSave }: { request: RequestEntry; busy: boolean; onSave: (body: object) => Promise<void> }) {
  const [reason, setReason] = useState("unreadable");
  const [explanation, setExplanation] = useState("");
  const [error, setError] = useState("");
  const pending = request.items.filter((item) => item.status === "pending" && !item.corrected);
  if (!pending.length) return null;
  function decide(items: Item[], outcome: "approved" | "rejected") {
    if (outcome === "rejected" && reason === "other" && !explanation.trim()) { setError("Explicația este obligatorie pentru Alt motiv."); return; }
    setError("");
    void onSave({ action: "decide", meetings: items.map((item) => item.meeting_id), outcome, reason: outcome === "rejected" ? reason : null, explanation: outcome === "rejected" ? explanation : "" });
  }
  return <section className={styles.review} aria-label="Evaluarea cererii">
    <p>Aprobă numai după verificarea exercițiului în Classroom. Aprobarea confirmă verificarea și motivează absența.</p>
    {error && <p role="alert">{error}</p>}
    <label className={ui.field}>Motivul respingerii<select value={reason} disabled={busy} onChange={(event) => setReason(event.target.value)}>{Object.entries(reasons).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
    <label className={ui.field}>Explicația respingerii{reason === "other" ? " (obligatorie)" : " (opțională)"}<textarea rows={2} disabled={busy} value={explanation} onChange={(event) => setExplanation(event.target.value)} /></label>
    <div className={styles.actions}><button className={ui.primary} disabled={busy} onClick={() => decide(pending, "approved")}>Aprobă toate</button><button className={ui.secondary} disabled={busy} onClick={() => decide(pending, "rejected")}>Respinge toate</button></div>
    <ul className={styles.items}>{pending.map((item) => <li key={item.meeting_id}>
      <span>{date.format(new Date(item.starts_at))}</span>
      <div className={styles.actions}><button className={ui.secondary} disabled={busy} onClick={() => decide([item], "approved")}>Aprobă</button><button className={ui.secondary} disabled={busy} onClick={() => decide([item], "rejected")}>Respinge</button></div>
    </li>)}</ul>
  </section>;
}
