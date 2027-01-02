import { useEffect, useState, type ComponentProps } from "react";
import { statuses } from "../attendance/correction";
import { AttendanceCorrection } from "../prezenta/[id]/attendance-correction";
import { HistoryDrawer } from "../prezenta/[id]/student-history";
import history from "../prezenta/[id]/student-history.module.css";
import ui from "../components/ui/ui.module.css";
import type { Selection, Student } from "./report";
import styles from "./report.module.css";

type Entry = Student["entries"][number];
type CorrectionRow = ComponentProps<typeof AttendanceCorrection>["row"];
const labels = { ...statuses, clarification: "În curs de clarificare", open: "Sesiune activă", excused: "Absență motivată", unregistered: "Neînregistrat" };
const date = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Bucharest" });

function Correction({ entry, refresh }: { entry: Entry; refresh: () => void }) {
  const [row, setRow] = useState<CorrectionRow>();
  const [failed, setFailed] = useState(false);
  const path = "/api/attendance/" + entry.session;
  useEffect(() => {
    const controller = new AbortController();
    fetch(path + "/roster?key=" + entry.key, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.active) throw new Error();
        setRow(result.row);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [path, entry.key]);
  if (failed) return <p role="alert">Situația s-a schimbat. <button onClick={refresh}>Reîncarcă raportul</button></p>;
  if (!row) return <p role="status">Se încarcă prezența…</p>;
  return <AttendanceCorrection path={path} row={row} refresh={refresh} active={false}
    outcomeVersion={entry.outcomeVersion} excused={entry.status === "excused"} />;
}

export function StudentPanel({ selection, state, label, close, refresh }: {
  selection: Selection; state: string; label: string; close: () => void; refresh: () => void;
}) {
  const { student, group } = selection;
  const [editing, setEditing] = useState<string>();
  const t = student.totals;
  const totals = [
    ["Laboratoare", t.held], ["Prezențe", t.present], ["Întârzieri", t.late], ["Motivate", t.excused],
    ["Absențe", t.absent], ["Neînregistrate", t.unregistered], ["Recunoscute", t.recognized], ["Minimum", t.minimum ?? "—"],
  ];
  return (
    <HistoryDrawer close={close}>
      <div className={styles.panel}>
        <h2>{student.name}</h2>
        <p>Nr. matricol: {student.matriculation ?? "—"} · {group.name}</p>
        <span className={ui.badge} data-state={state}>{label}</span>
      </div>
      <dl className={history.totals}>
        {totals.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
      <h3>Întâlniri</h3>
      {!group.meetings.length && <p>Nu sunt laboratoare încheiate în această perioadă.</p>}
      {[...group.meetings, ...group.pending.filter((meeting) => !meeting.held)]
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()).map((meeting) => {
        const entry = student.entries.find((item) => item.meeting === meeting.id);
        return <section className={styles.meeting} key={meeting.id}>
          <strong>{date.format(new Date(meeting.starts_at))}</strong>
          <p>{entry ? labels[entry.status] : meeting.active ? "Sesiune activă" : "De verificat"}</p>
          {meeting.active && meeting.held ? <p>Sesiune redeschisă. Așteaptă închiderea ei.</p> : entry &&
            (editing === entry.meeting ?
              <Correction key={entry.outcomeVersion} entry={entry} refresh={refresh} /> :
              <button onClick={() => setEditing(entry.meeting)}>Modifică prezența</button>)}
        </section>;
      })}
    </HistoryDrawer>
  );
}
