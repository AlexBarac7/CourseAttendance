import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { evaluateBrowserSignals, evaluateNetworkSignals, explainStaleCode } from "./signals";
import { rateLabel, repeatedInvalid, score, type Signal } from "./scoring";
import { json } from "../api/courses/access";

type Attempt = Parameters<typeof evaluateBrowserSignals>[0][number] &
  Parameters<typeof evaluateNetworkSignals>[0][number] & { submission_id: string | null; received_at: Date };
type Snapshot = ReturnType<typeof score> & { observations: string[] };
type Decision = {
  outcome: "defer" | "dismiss" | "confirm";
  reason: string;
  note: string;
  at: string;
  snapshot: Snapshot;
  falsePositives: Signal[];
};
type Person = { student_id: string | null; status: string | null; checked_in_at: Date | null; name: string };

export async function evaluateSession(db: PoolClient, session: string) {
  const { rows } = await db.query<Attempt>(
    `select id,session_id,student_id,received_at,outcome,submission_id,matched_window,
      browser_pseudonym,network_pseudonym,network_country_pseudonym
     from private.attendance_attempts where session_id=$1 order by received_at,id`,
    [session],
  );
  const { rows: decisions } = await db.query<Decision & { student_id: string }>(
    `select student_id, outcome, reason, note, decided_at as at, snapshot, false_positives as "falsePositives"
     from private.attendance_reviews where session_id=$1 order by id`,
    [session],
  );

  // No independently verified pilot cases are available under Q-004.
  // Never infer a denominator from instructor dismissals.
  const pilotRates = new Map<Signal, Parameters<typeof rateLabel>[0]>();
  const attempts = Map.groupBy(rows, (r) => r.student_id);
  const historyByStudent = Map.groupBy(decisions, (r) => r.student_id);
  const browser = Map.groupBy(evaluateBrowserSignals(rows), (r) => r.student_id);
  const context = evaluateNetworkSignals(rows).map(({ observation, possibleCauses, limitation }) =>
    [observation, possibleCauses, limitation].join(" "),
  );

  function evaluate(student: string) {
    const journal = attempts.get(student) ?? [];
    const history = (historyByStudent.get(student) ?? []).map((row) => ({
      outcome: row.outcome,
      reason: row.reason,
      note: row.note,
      at: row.at,
      snapshot: row.snapshot,
      falsePositives: row.falsePositives,
    }));
    const shared = browser.get(student) ?? [];
    const signals: Signal[] = shared.map((item) => item.type);
    const observations = shared.map((item) => item.observation);
    if (shared.length)
      observations.push(
        shared[0].possibleCauses + " " + shared[0].limitation + " Verificați prezența celor implicați.",
      );
    const stale = journal.find((a) => a.outcome === "stale_code");
    if (stale) {
      const explanation = explainStaleCode(stale.outcome)!;
      signals.push("stale_code");
      observations.push([explanation.observation, explanation.possibleCauses, explanation.limitation].join(" "));
    }
    if (repeatedInvalid(journal)) {
      signals.push("invalid_code");
      observations.push(
        "Cel puțin trei trimiteri distincte cu cod invalid în 60 de secunde. Codul ar fi putut fi greu de citit. Verificați dacă studentul a avut dificultăți la introducerea lui.",
      );
    }
    const accepted = journal.find((row) => row.outcome === "accepted");
    const limited =
      !accepted?.browser_pseudonym || journal.some((row) => row.outcome === "invalid_code" && !row.submission_id);
    const dismissed = history
      .filter((d) => d.outcome === "dismiss")
      .flatMap((d) => d.snapshot.contributions.map((item) => item.key));
    const result = score(signals, dismissed);
    const last = history.at(-1);
    const resolved = last?.outcome === "confirm" || (last?.outcome === "dismiss" && !result.total);
    const snapshot = resolved ? last.snapshot : { ...result, observations };
    // Bind a decision to the exact evidence and review version seen by the instructor.
    const token = createHash("sha256")
      .update(JSON.stringify([session, student, history.length, snapshot, journal.map((r) => r.id)]))
      .digest("hex");
    return {
      key: createHash("sha256")
        .update(session + student)
        .digest("hex"),
      ...snapshot,
      limited,
      history,
      token,
      resolved,
      pending: !resolved && snapshot.pending,
      rates: snapshot.contributions.map(({ key }) => ({ key, label: rateLabel(pilotRates.get(key) ?? []) })),
      reopened: !resolved && dismissed.length > 0,
      timeline: journal.map((a) => ({ at: a.received_at.toISOString(), outcome: a.outcome })),
    };
  }
  return { context, evaluate };
}

export type Review = ReturnType<Awaited<ReturnType<typeof evaluateSession>>["evaluate"]>;

export async function decide(
  db: PoolClient,
  session: string,
  instructor: string,
  people: Person[],
  evaluate: (student: string) => Review,
  body: Record<string, unknown>,
) {
  const { outcome, token, reason = "", note = "", falsePositives = [] } = body;
  const invalid = () => json({ error: "Invalid review" }, 400);
  if (
    (outcome !== "dismiss" && outcome !== "confirm" && outcome !== "defer") ||
    typeof token !== "string" ||
    typeof note !== "string" ||
    typeof reason !== "string" ||
    (outcome !== "defer" && !reason.trim()) ||
    !Array.isArray(falsePositives) ||
    new Set(falsePositives).size !== falsePositives.length ||
    (outcome !== "dismiss" && falsePositives.length)
  )
    return invalid();

  for (const person of people) {
    const student = person.student_id;
    if (!student) continue;
    const review = evaluate(student);
    if (review.token !== token) continue;
    if (
      review.resolved ||
      !review.total ||
      falsePositives.some((key) => !review.contributions.some((item) => item.key === key && item.points))
    )
      return invalid();
    const { contributions, raw, total, band, pending, observations } = review;
    const snapshot: Snapshot = { contributions, raw, total, band, pending, observations };
    await db.query(
      `insert into private.attendance_reviews
       (session_id,student_id,instructor_id,outcome,reason,note,snapshot,false_positives,previous_status,resulting_status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        session,
        student,
        instructor,
        outcome,
        reason.trim(),
        note.trim(),
        snapshot,
        falsePositives,
        person.status,
        outcome === "confirm" ? "absent" : person.status,
      ],
    );
    if (outcome === "confirm") {
      await db.query(
        `insert into attendance_records(session_id,student_id,status) values($1,$2,'absent')
         on conflict(session_id,student_id) do update set status='absent'`,
        [session, student],
      );
    }
    return json({ saved: true });
  }
  return json({ error: "Review changed" }, 409);
}
