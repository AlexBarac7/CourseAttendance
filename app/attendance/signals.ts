// The journal already gives valid matches and idempotent retries precedence.
export function explainStaleCode(outcome: string) {
  if (outcome !== "stale_code") return null;

  return {
    observation: "Codul introdus corespunde celui de acum două rotații. Încercarea a fost respinsă.",
    possibleCauses: "O fotografie cu un cod anterior sau o întârziere de rețea poate explica rezultatul.",
    limitation: "Sistemul nu poate stabili cum a fost obținut codul sau dacă studentul se afla în sală.",
  };
}
