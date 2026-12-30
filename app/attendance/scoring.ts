// D-050 defines weights only. No location source is connected.
export const locationPoints = {
  unavailable: 0,
  inside: 0,
  uncertainNear: 0,
  uncertainFar: 20,
  campusFar: 20,
  outside: 50,
} as const;

const weights = { shared_browser: 40, rapid_check_in: 20, stale_code: 10, invalid_code: 15 };
export type BaseSignal = keyof typeof weights;
export type LocationClass = keyof typeof locationPoints | "uncertainCampus";
export type Signal = BaseSignal | LocationClass;
export const labels = {
  unavailable: "Localizare indisponibilă",
  inside: "În zona laboratorului",
  uncertainNear: "Estimare imprecisă în limita de 100 m",
  uncertainFar: "Estimare imprecisă peste 100 m",
  uncertainCampus: "Peste 100 m de laborator, poziție incertă față de campus",
  campusFar: "În campus, în afara zonei laboratorului",
  outside: "În afara campusului",
  shared_browser: "Posibil dispozitiv folosit în comun",
  rapid_check_in: "Înregistrări apropiate în timp",
  stale_code: "Cod de prezență expirat",
  invalid_code: "Coduri invalide repetate",
};

const bands = [
  { label: "Redusă", range: "0–19", min: 0 },
  { label: "Medie", range: "20–49", min: 20 },
  { label: "Ridicată", range: "50–74", min: 50 },
  { label: "Foarte ridicată", range: "75–100", min: 75 },
];

export function priority(total: number) {
  const index = bands.findLastIndex((band) => total >= band.min);
  return { index, ...bands[index] };
}

export function score(
  signals: readonly BaseSignal[],
  dismissed: readonly Signal[] = [],
  location?: LocationClass,
) {
  const contributions: { key: Signal; points: number }[] = (Object.keys(weights) as BaseSignal[])
    .filter((key) => signals.includes(key))
    .map((key) => ({ key, points: dismissed.includes(key) ? 0 : weights[key] }));
  if (location) {
    const points = location === "uncertainCampus" ? 20 : locationPoints[location];
    contributions.push({ key: location, points: dismissed.includes(location) ? 0 : points });
  }
  const raw = contributions.reduce((sum, item) => sum + item.points, 0);
  const total = Math.min(100, raw);
  const band = priority(total);
  return { contributions, raw, total, band, pending: band.index > 0 };
}

type Submission = { received_at: Date; submission_id: string | null; outcome: string };

export function repeatedInvalid(rows: Submission[]) {
  // A journal row without submission identity cannot establish a distinct action.
  const seen = new Set<string>();
  const times: number[] = [];
  for (const row of rows
    .filter((r) => r.outcome === "invalid_code")
    .sort((a, b) => a.received_at.getTime() - b.received_at.getTime())) {
    if (!row.submission_id || seen.has(row.submission_id)) continue;
    seen.add(row.submission_id);
    const time = row.received_at.getTime();
    times.push(time);
    if (times.length >= 3 && time - times[times.length - 3] <= 60000) return true;
  }
  return false;
}

type Case = "falsePositive" | "clear" | "trial" | "ineligible" | "unverified";
// Caller supplies one independently verified classification per case for one signal.
function counts(cases: Case[]) {
  const eligible = cases.filter((c) => c === "clear" || c === "falsePositive");
  const flagged = eligible.filter((c) => c === "falsePositive").length;
  return { flagged, total: eligible.length, rate: eligible.length ? (100 * flagged) / eligible.length : null };
}

export function falsePositiveRate(cases: Case[]) {
  return counts(cases).rate;
}

export function rateLabel(cases: Case[]) {
  const { flagged, total, rate } = counts(cases);
  return rate === null ? "Date indisponibile" : rate.toLocaleString("ro-RO") + "% (" + flagged + "/" + total + ")";
}
