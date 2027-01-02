import type { MeetingOutcome } from "./outcomes";

export function summarizeMeetings(
  entries: Pick<MeetingOutcome, "status" | "active" | "held">[],
  allowed: number | null,
  subgroup?: { held: number; incomplete: boolean },
) {
  const held = subgroup?.held ?? entries.filter((entry) => entry.held).length;
  return summarizeAttendance(entries.map((entry) => entry.status), allowed, {
    held, final: false, incomplete: subgroup?.incomplete || entries.some((entry) => entry.active),
  });
}

export function summarizeAttendance(statuses: string[], allowed: number | null, period?: { held: number; final: boolean; incomplete?: boolean }) {
  const count = (status: string) => statuses.filter((value) => value === status).length;
  const present = count("present") + count("late");
  const excused = count("excused");
  const absent = count("absent");
  const total = present + excused + absent;
  const clarification = count("clarification");
  let warning: { label: string; index: number } | null = null;
  if (allowed !== null && !clarification) {
    let index = 0;
    if (absent > allowed) index = 3;
    else if (absent === allowed) index = 2;
    else if (allowed >= 2 && allowed - absent === 1) index = 1;
    warning = { index, label: ["Situație bună", "Atenție", "Limită atinsă", "Limită depășită"][index] };
  }
  const unregistered = count("unregistered");
  const recognized = present + excused;
  const held = period?.held ?? total + unregistered + clarification;
  const minimum = allowed === null || clarification ? null : Math.max(0, held - allowed);
  let situation: "undetermined" | "current" | "met" | "unmet" = "undetermined";
  if (minimum !== null && held > 0 && !period?.incomplete && !unregistered && !statuses.includes("open") && total === held) {
    situation = "current";
    if (period?.final) situation = recognized >= minimum ? "met" : "unmet";
  }
  return { present, late: count("late"), excused, absent, unregistered, clarification, total, held, minimum, recognized, situation,
    percentage: total ? Math.round((present + excused) * 10000 / total) / 100 : null, allowed, warning };
}
