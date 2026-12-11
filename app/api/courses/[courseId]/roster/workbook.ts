import { readXlsx, XlsxError, type CellValue } from "datareader-excel";
import { MAX_ROSTER_ROWS, type RosterEntry, type RosterIssue } from "@/app/roster/format";

type Result = { entries: RosterEntry[] } | { issues: RosterIssue[] };

function blank(value: CellValue) {
  return value == null || (typeof value === "string" && !value.trim());
}

function positiveIntegerText(value: CellValue | undefined) {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0;
  return typeof value === "string" && /^\d+$/.test(value.trim()) && /[1-9]/.test(value);
}

function isHeader(row: CellValue[]) {
  const values = row.slice(0, 5).map((cell) => typeof cell === "string"
    ? cell.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "")
    : "");
  return ["nr", "nrcrt", "numarcurent"].includes(values[0])
    && ["nrmatricol", "numarmatricol", "matricol"].includes(values[1])
    && ["numesiprenume", "numeprenume", "numesiprenumestudent", "numecomplet"].includes(values[2])
    && ["semigrupa", "grupa", "subgrupa"].includes(values[3])
    && ["email", "adresadeemail", "emailinstitutional", "emailuniversitar", "adresaemail"].includes(values[4]);
}

export async function readRoster(bytes: Uint8Array): Promise<Result> {
  let sheets;
  try {
    ({ sheets } = await readXlsx(bytes, { maxCells: 12_000, maxInflatedBytes: 4 * 1024 * 1024 }));
  } catch (error) {
    if (!(error instanceof XlsxError)) throw error;
    return { issues: [{ message: "Fișierul Excel este invalid, protejat sau prea mare." }] };
  }
  if (sheets.length !== 1) {
    return { issues: [{ message: "Fișierul trebuie să conțină o singură foaie de calcul." }] };
  }

  const entries: RosterEntry[] = [];
  const issues: RosterIssue[] = [];
  const numbers = new Set<string>();
  const emails = new Set<string>();
  let first = true;
  let nonEmptyRows = 0;
  for (const [index, cells] of sheets[0].rows.entries()) {
    if (cells.every(blank)) continue;
    const row = index + 1;
    const [order, matric, name, group, address] = cells;
    if (first) {
      first = false;
      if (isHeader(cells) && cells.slice(5).every(blank)) continue;
    }
    if (++nonEmptyRows > MAX_ROSTER_ROWS) {
      return { issues: [{ message: `Fișierul poate conține cel mult ${MAX_ROSTER_ROWS} de studenți.` }] };
    }

    const number = typeof matric === "string" ? matric.trim()
      : typeof matric === "number" && positiveIntegerText(matric) ? String(matric) : "";
    const fullName = typeof name === "string" ? name.trim() : "";
    const subgroupText = typeof group === "string" ? group.trim() : group;
    const subgroup = subgroupText === "1" ? 1 : subgroupText === "2" ? 2 : subgroupText;
    const email = typeof address === "string" ? address.trim().toLowerCase() : "";
    let message: string | undefined;
    if (cells.slice(5).some((cell) => !blank(cell)) || !positiveIntegerText(order)) {
      message = "Respectă ordinea coloanelor A–E și completează numărul curent.";
    } else if (!number || number.length > 64 || /\p{Cc}/u.test(number)) {
      message = "Numărul matricol lipsește sau are un format invalid.";
    } else if (!fullName || fullName.length > 200) {
      message = "Numele complet lipsește sau este prea lung.";
    } else if (subgroup !== 1 && subgroup !== 2) {
      message = "Semigrupa trebuie să fie 1 sau 2.";
    } else if (email.length > 254 || !/^[^@\s]+@ulbsibiu\.ro$/.test(email)) {
      message = "Completează o adresă universitară @ulbsibiu.ro.";
    } else if (numbers.has(number) || emails.has(email)) {
      message = "Numărul matricol sau adresa de e-mail apare de mai multe ori.";
    }
    if (message) {
      issues.push({ row, message });
      continue;
    }
    if (subgroup !== 1 && subgroup !== 2) continue;
    numbers.add(number);
    emails.add(email);
    entries.push({ source_row: row, matriculation_number: number, full_name: fullName, email, subgroup });
  }

  if (issues.length) return { issues };
  return entries.length ? { entries } : { issues: [{ message: "Fișierul nu conține studenți." }] };
}
