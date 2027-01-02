import { expect, test } from "vitest";
import ExcelJS from "exceljs";
import { readXlsx } from "datareader-excel";
import { buildWorkbook } from "../app/attendance/report-workbook";
import type { CourseReport } from "../app/attendance/course-report";
import { summarizeAttendance } from "../app/attendance/summary";

const statuses = ["present", "late", "excused", "absent", "unregistered"] as const;
const generated = new Date("2027-01-05T10:00:00Z");
function fixture(count = 1, dates = 5): CourseReport {
  const meetings = Array.from({ length: dates }, (_, index) => ({
    id: "internal-" + index, group_id: "private-group", starts_at: new Date(Date.UTC(2027, 0, index + 1, 8)), held: true, active: false,
  }));
  const entries = meetings.map((meeting, i) => ({
    meeting: meeting.id, status: statuses[i % statuses.length], session: "private-session",
    key: "private-key", active: false, outcomeVersion: "private-version",
  }));
  const students = Array.from({ length: count }, (_, index) => ({
    name: index ? "Demo " + index : "=Demo", matriculation: "00" + index, studentId: null,
    entries, totals: summarizeAttendance(entries.map((e) => e.status), 1, { held: dates, final: false }),
  }));
  return {
    course: "Demo", period: { start: "2027-01-01", end: "2027-02-01" }, periodEnded: false,
    academicYear: "2026/2027", semester: "I", allowed: 1,
    groups: [
      { id: "private-group", name: "31/1", meetings, pending: [], students },
      { id: "private-group-2", name: "31/2", meetings: [], pending: [], students: [] },
    ],
  };
}

async function read(report: CourseReport) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await buildWorkbook(report, generated));
  return book;
}

test("the two worksheets retain identifiers, metadata, outcomes and subgroup dates", async () => {
  const bytes = await buildWorkbook(fixture(), generated);
  const { sheets } = await readXlsx(new Uint8Array(bytes));
  expect(sheets[0].rows[6][1]).toBe("000");
  expect(sheets[1].rows[4].slice(3)).toEqual(["P", "Î", "M", "A", "N"]);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  expect(book.worksheets.map((sheet) => sheet.name)).toEqual(["Situație semestrială", "Prezențe pe laborator"]);
  const [summary, detail] = book.worksheets;
  expect(summary.getCell("A2").text).toContain("2026/2027");
  expect(summary.getCell("A3").text).toContain("12:00");
  expect(summary.getCell("A7").value).toBe("=Demo");
  expect(summary.getCell("B7").value).toBe("000");
  expect(summary.getCell("B7").numFmt).toBe("@");
  expect(summary.getRow(7).values).toEqual([, "=Demo", "000", "31/1", 5, 2, 1, 1, 1, 1, 3, 4, "De verificat"]);
  expect(detail.getCell("D4").text).toContain("10:00");
  expect(detail.getRow(5).values).toEqual([, "=Demo", "000", "31/1", "P", "Î", "M", "A", "N"]);
  expect(new Set(["D", "E", "F", "G", "H"].map((col) => JSON.stringify(detail.getCell(col + "5").fill))).size).toBe(5);
  for (const sheet of book.worksheets) {
    expect(sheet.pageSetup.orientation).toBe("landscape");
    expect(sheet.views[0].state).toBe("frozen");
    expect(JSON.stringify(sheet.getRows(1, sheet.rowCount)?.map((row) => row.values))).not.toMatch(/private-|internal-/);
  }
  expect(summary.autoFilter).toBeTruthy();
  expect(detail.getTable("Laboratoare1").getColumn(0).filterButton).toBe(true);
  expect(detail.pageSetup.printTitlesRow).toBe("1:2");
  expect(summary.pageSetup.printTitlesRow).toBe("1:6");
});

test("repeat the correct subgroup header on each print block without losing or duplicating results", async () => {
  const report = fixture(35, 18);
  const detail = (await read(report)).worksheets[1];
  let cells = 0;
  let headers = 0;
  detail.eachRow((row) => {
    if (row.getCell(1).text === "Nume și prenume" && row.getCell(4).text) {
      headers++;
      expect(row.getCell(4).text).toMatch(/10:00/);
    }
    if (row.getCell(3).text === "31/1") {
      row.eachCell((cell, index) => {
        if (index > 3) {
          expect(["P", "Î", "M", "A", "N"]).toContain(cell.text);
          cells++;
        }
      });
    }
  });
  expect(headers).toBeGreaterThan(1);
  expect(cells).toBe(35 * 18);
});

test("unknown periods do not invent academic metadata or final eligibility", async () => {
  const report = fixture();
  report.academicYear = report.semester = null;
  report.allowed = report.periodEnded = null;
  const summary = (await read(report)).worksheets[0];
  expect(summary.getCell("A2").text).toContain("Neconfirmat");
  expect(summary.getCell("L7").text).toBe("De verificat");
});

test("a disputed attendance cell displays the same status as the report", async () => {
  const report = fixture();
  const entry = report.groups[0].students[0].entries[0];
  Object.assign(entry, { status: "clarification" });
  const book = await read(report);
  expect(book.worksheets[1].getRow(5).getCell(4).text).toBe("În curs de clarificare");
});
