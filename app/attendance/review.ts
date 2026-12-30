import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { evaluateBrowserSignals, evaluateNetworkSignals, explainStaleCode } from "./signals";
import { rateLabel, repeatedInvalid, score, type BaseSignal, type LocationClass, type Signal } from "./scoring";
import { json } from "../api/courses/access";

const locationExplanation: Record<LocationClass, string> = {
  unavailable: "Lipsa informațiilor despre localizare nu adaugă puncte.",
  inside: "Clasificarea indică zona laboratorului și nu adaugă puncte.",
  uncertainNear: "Estimarea nu depășește 100 m și nu adaugă puncte.",
  uncertainFar:
    "Estimarea depășește 100 m, dar este imprecisă. Studentul ar putea fi în clădire. Verificați dacă este în sală.",
  uncertainCampus:
    "Dispozitivul pare să fie la peste 100 m de laborator. Precizia localizării nu permite stabilirea poziției față de limita campusului. Verificați dacă studentul este în sală.",
  campusFar:
    "Dispozitivul pare să fie în campus, la peste 100 m de centrul zonei laboratorului. Verificați dacă studentul este în sală.",
  outside:
    "Dispozitivul pare să fie în afara campusului. Localizarea poate fi imprecisă. Verificați dacă studentul este în sală.",
};

type Attempt = Parameters<typeof evaluateBrowserSignals>[0][number] &
  Parameters<typeof evaluateNetworkSignals>[0][number] & { submission_id: string | null; received_at: Date };
type Snapshot = ReturnType<typeof score> & {
  observations: string[];
  technical?: string[];
  awaitingSync?: boolean;
  limited?: boolean;
};
type Decision = {
  outcome: "defer" | "dismiss" | "confirm";
  reason: string;
  note: string;
  at: string;
  snapshot: Snapshot;
  falsePositives: Signal[];
};
type Person = {
  version: string;
  student_id: string | null;
  status: string | null;
  checked_in_at: Date | null;
  name: string;
};

type StoredDecision = Decision & { session_id: string; student_id: string };
type Input = {
  session_id: string;
  student_id: string;
  awaiting_sync: boolean;
  classification: LocationClass | null;
};

export async function evaluateSession(db: PoolClient, session: string) {
  const forSession = await sessionEvaluators(db, [session]);
  return forSession(session);
}

// Batch the history read, then isolate the evidence before computing any signals.
export async function sessionEvaluators(db: PoolClient, sessions: string[]) {
  const { rows } = await db.query<Attempt>(
    `select id,session_id,student_id,received_at,outcome,submission_id,matched_window,
      browser_pseudonym,network_pseudonym,network_country_pseudonym
     from private.attendance_attempts where session_id=any($1::uuid[]) order by received_at,id`,
    [sessions],
  );
  const { rows: decisions } = await db.query<StoredDecision>(
    `select session_id,student_id, outcome, reason, note, decided_at as at, snapshot, false_positives as "falsePositives"
     from private.attendance_reviews where session_id=any($1::uuid[]) order by id`,
    [sessions],
  );
  const { rows: inputs } = await db.query<Input>(
    "select session_id,student_id, awaiting_sync, classification from private.synthetic_review_inputs where session_id=any($1::uuid[])",
    [sessions],
  );
  const journals = Map.groupBy(rows, (r) => r.session_id);
  const histories = Map.groupBy(decisions, (r) => r.session_id);
  const fixtures = Map.groupBy(inputs, (r) => r.session_id);
  return (session: string) =>
    buildSession(session, journals.get(session) ?? [], histories.get(session) ?? [], fixtures.get(session) ?? []);
}

function buildSession(session: string, rows: Attempt[], decisions: StoredDecision[], inputs: Input[]) {
  const fixtures = new Map(inputs.map((row) => [row.student_id, row]));

  // No independently verified pilot cases are available under Q-004.
  // Never infer a denominator from instructor dismissals.
  const pilotRates = new Map<Signal, Parameters<typeof rateLabel>[0]>();
  const attempts = Map.groupBy(rows, (r) => r.student_id);
  const historyByStudent = Map.groupBy(decisions, (r) => r.student_id);
  const browser = Map.groupBy(evaluateBrowserSignals(rows), (r) => r.student_id);
  const context = evaluateNetworkSignals(rows).map(({ observation, possibleCauses, limitation }) =>
    [observation, possibleCauses, limitation].join(" "),
  );

  function evaluate(student: string, version: string) {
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
    const signals: BaseSignal[] = shared.map((item) => item.type);
    const technical = shared.map((item) => item.observation);
    const observations: string[] = shared.map((item) =>
      item.type === "shared_browser"
        ? "Este posibil ca studenții să fi folosit același dispozitiv pentru a confirma prezența."
        : "Două confirmări au ajuns aproape simultan. O întârziere a conexiunii poate explica acest lucru.",
    );
    if (shared.length)
      observations.push(
        shared[0].possibleCauses + " " + shared[0].limitation + " Verificați prezența celor implicați.",
      );
    const stale = journal.find((a) => a.outcome === "stale_code");
    if (stale) {
      const explanation = explainStaleCode(stale.outcome)!;
      signals.push("stale_code");
      technical.push(explanation.observation);
      observations.push(
        "Aplicația a respins un cod expirat. " + explanation.possibleCauses + " Verificați ora încercării.",
      );
    }
    if (repeatedInvalid(journal)) {
      signals.push("invalid_code");
      observations.push(
        "Cel puțin trei trimiteri distincte cu cod invalid în 60 de secunde. Codul ar fi putut fi greu de citit. Verificați dacă studentul a avut dificultăți la introducerea lui.",
      );
    }
    const accepted = journal.find((row) => row.outcome === "accepted");
    const input = fixtures.get(student);
    const awaitingSync = input?.awaiting_sync ?? false;
    const location = input?.classification ?? undefined;
    if (location) observations.push("Scenariu sintetic. " + locationExplanation[location]);
    const limited =
      !accepted?.browser_pseudonym || journal.some((row) => row.outcome === "invalid_code" && !row.submission_id);
    const dismissed = history
      .filter((d) => d.outcome === "dismiss")
      .flatMap((d) => d.snapshot.contributions.filter((item) => item.points > 0).map((item) => item.key));
    const result = score(signals, dismissed, location);
    const last = history.at(-1);
    const resolved = last?.outcome === "confirm" || (last?.outcome === "dismiss" && !result.total);
    const snapshot = resolved ? last.snapshot : { ...result, observations, technical };
    // Bind a decision to the exact evidence and review version seen by the instructor.
    const token = createHash("sha256")
      .update(
        JSON.stringify([
          session,
          student,
          version,
          history.length,
          awaitingSync,
          location,
          snapshot,
          journal.map((r) => r.id),
        ]),
      )
      .digest("hex");
    return {
      ...snapshot,
      awaitingSync,
      limited,
      history,
      token,
      resolved,
      pending: !resolved && (snapshot.pending || last?.outcome === "defer"),
      rates: snapshot.contributions
        .filter((item) => item.points > 0)
        .map(({ key }) => ({ key, label: rateLabel(pilotRates.get(key) ?? []) })),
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
  evaluate: (student: string, version: string) => Review,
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
    const review = evaluate(student, person.version);
    if (review.token !== token) continue;
    if (
      review.resolved ||
      !review.total ||
      falsePositives.some((key) => !review.contributions.some((item) => item.key === key && item.points))
    )
      return invalid();
    const { contributions, raw, total, band, pending, observations, technical, awaitingSync, limited } = review;
    const snapshot: Snapshot = {
      contributions,
      raw,
      total,
      band,
      pending,
      observations,
      technical,
      awaitingSync,
      limited,
    };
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
