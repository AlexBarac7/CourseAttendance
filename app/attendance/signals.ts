// The journal already gives valid matches and idempotent retries precedence.
export function explainStaleCode(outcome: string) {
  if (outcome !== "stale_code") return null;

  return {
    observation: "Codul introdus corespunde celui de acum două rotații. Încercarea a fost respinsă.",
    possibleCauses: "O fotografie cu un cod anterior sau o întârziere de rețea poate explica rezultatul.",
    limitation: "Sistemul nu poate stabili cum a fost obținut codul sau dacă studentul se afla în sală.",
  };
}

type JournalAttempt = {
  id: string;
  session_id: string;
  student_id: string;
  outcome: string;
  browser_pseudonym: Buffer | null;
  received_at: Date | null;
};

type BrowserSignal = {
  session_id: string;
  student_id: string;
  observation: string;
  possibleCauses: string;
  limitation: string;
} & (
  | { type: "shared_browser"; accountCount: number }
  | { type: "rapid_check_in"; intervalMs: number }
);

export function evaluateBrowserSignals(attempts: readonly JournalAttempt[]): BrowserSignal[] {
  const accepted = attempts.filter(row => row.outcome === "accepted").map(row => {
    const ms = row.received_at?.getTime();
    return { row, time: ms !== undefined && Number.isFinite(ms) ? ms : Infinity };
  });
  // Missing times sort last. Journal IDs break ties independently of query order.
  accepted.sort((a, b) => a.time - b.time || a.row.id.localeCompare(b.row.id));

  const seen = new Set<string>();
  const groups = new Map<string, typeof accepted>();
  for (const entry of accepted) {
    const { session_id, student_id, browser_pseudonym } = entry.row;
    const account = session_id + ":" + student_id;
    if (seen.has(account)) continue;
    seen.add(account);
    if (browser_pseudonym?.length !== 32) continue;
    const profile = session_id + ":" + browser_pseudonym.toString("hex");
    const group = groups.get(profile);
    if (group) group.push(entry);
    else groups.set(profile, [entry]);
  }

  const signals: BrowserSignal[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    for (const [index, { row, time }] of group.entries()) {
      const account = { session_id: row.session_id, student_id: row.student_id };
      signals.push({
        ...account,
        type: "shared_browser",
        accountCount: group.length,
        observation: `În această sesiune, ${group.length} conturi au înregistrat prezența din același profil de browser.`,
        possibleCauses: "Un student ar fi putut împrumuta telefonul unui coleg.",
        limitation: "Sistemul nu poate stabili cine a folosit telefonul sau cine era în sală.",
      });

      // Each account appears once, so the closest other account is a time neighbor.
      if (!Number.isFinite(time)) continue;
      const previous = group[index - 1]?.time ?? -Infinity;
      const next = group[index + 1]?.time ?? Infinity;
      const intervalMs = Math.min(time - previous, next - time);
      if (intervalMs > 1000) continue;
      signals.push({
        ...account,
        type: "rapid_check_in",
        intervalMs,
        observation: `Serverul a înregistrat prezența pentru două conturi din același profil de browser la ${intervalMs} ms distanță.`,
        possibleCauses: "Întârzierile de rețea sau așteptarea în baza de date pot apropia momentele înregistrării.",
        limitation: "Intervalul nu arată cât de repede s-a trecut de la un cont la altul sau cine a folosit acele conturi.",
      });
    }
  }
  return signals;
}
