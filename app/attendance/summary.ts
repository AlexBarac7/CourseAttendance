export function summarizeAttendance(statuses: string[], allowed: number | null) {
  const count = (status: string) => statuses.filter((value) => value === status).length;
  const present = count("present") + count("late");
  const excused = count("excused");
  const absent = count("absent");
  const total = present + excused + absent;
  let warning: { label: string; index: number } | null = null;
  if (allowed !== null) {
    let index = 0;
    if (absent > allowed) index = 3;
    else if (absent === allowed) index = 2;
    else if (allowed >= 2 && allowed - absent === 1) index = 1;
    warning = { index, label: ["Situație bună", "Atenție", "Limită atinsă", "Limită depășită"][index] };
  }
  return { present, late: count("late"), excused, absent, unregistered: count("unregistered"), total,
    percentage: total ? Math.round((present + excused) * 10000 / total) / 100 : null, allowed, warning };
}
