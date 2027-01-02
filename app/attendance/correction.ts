export const reasons = {
  no_internet: "Student fără acces la internet",
  technical: "Probleme tehnice",
  no_phone: "Student fără telefon",
  other: "Alt motiv",
};
export const statuses = { present: "Prezent", late: "Întârziat", absent: "Absent" };
export type Status = keyof typeof statuses;
export type Correction = {
  previous: Status | "unregistered" | "clarification";
  status: Status;
  reason: keyof typeof reasons;
  note: string;
  at: string;
};

export function countsAsPresent(status: Status | null) {
  return status === "present" || status === "late";
}

export function correctionStatus(status: Status | null, active: boolean, unregistered: boolean) {
  return status ?? (active || unregistered ? "unregistered" : "absent");
}
