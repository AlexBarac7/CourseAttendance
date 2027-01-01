import type { CourseReport } from "./course-report";

type Student = CourseReport["groups"][number]["students"][number];
type Period = CourseReport["period"];

const labels = {
  all: "Total studenți", met: "Cerință îndeplinită", unmet: "Cerință neîndeplinită",
  undetermined: "De verificat",
};
export type Filter = keyof typeof labels;

export function situation(student: Student, ended: boolean | null): Exclude<Filter, "all"> {
  const { situation, recognized, minimum } = student.totals;
  if (situation !== "current") return situation;
  if (ended || minimum === null) return "undetermined";
  return recognized >= minimum ? "met" : "unmet";
}

export function periodName({ start, end }: Period) {
  return [start, end].map((s) => s.split("-").reverse().join(".")).join(" – ");
}

export function reportLabels(ended: boolean | null) {
  return ended === false
    ? { ...labels, met: "Prag atins până acum", unmet: "Sub prag momentan" } : labels;
}

export const reportHeaders = [
  "Nume și prenume", "Nr. matricol", "Semigrupa", "Laboratoare ținute", "Prezențe",
  "Din care întârzieri", "Motivate aprobate", "Absențe", "Neînregistrate", "Total recunoscut",
  "Minimum necesar", "Situația",
];

export function reportValues(student: Student, group: string) {
  const t = student.totals;
  return [student.name, student.matriculation ?? "—", group, t.held, t.present, t.late, t.excused,
    t.absent, t.unregistered, t.recognized, t.minimum ?? "—"];
}
