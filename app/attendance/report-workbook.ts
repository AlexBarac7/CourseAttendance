import ExcelJS from "exceljs";
import type { CourseReport } from "./course-report";
import { periodName, reportHeaders, reportLabels, reportValues, situation } from "./report-presentation";

const indigo = "FF151B2E";
const statusColors = { met: "FFDCFCE7", unmet: "FFFEE2E2", undetermined: "FFFEF3C7" };
const legend = {
  present: ["P", "Prezent", "FFDCFCE7"],
  late: ["Î", "Întârziat", "FFFEF3C7"],
  excused: ["M", "Motivat", "FFE0E7FF"],
  absent: ["A", "Absent", "FFFEE2E2"],
  unregistered: ["N", "Neînregistrat", "FFE5E7EB"],
  clarification: ["În curs de clarificare", "În curs de clarificare", "FFFEF3C7"],
} as const;
const localTime = new Intl.DateTimeFormat("ro-RO", {
  dateStyle: "short", timeStyle: "short", timeZone: "Europe/Bucharest",
});

function fill(cell: ExcelJS.Cell, argb: string) {
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
}

function header(row: ExcelJS.Row) {
  row.height = 36;
  row.eachCell((cell) => {
    fill(cell, indigo);
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
}

function title(sheet: ExcelJS.Worksheet, text: string, width: number) {
  const row = sheet.addRow([text]);
  sheet.mergeCells(row.number, 1, row.number, width);
  row.height = 24;
  const cell = row.getCell(1);
  cell.font = { bold: true, color: { argb: indigo } };
  cell.alignment = { vertical: "middle", wrapText: true };
}

function formatStudent(row: ExcelJS.Row, index: number) {
  row.height = 30;
  row.eachCell((cell, column) => {
    cell.alignment = { vertical: "middle", horizontal: column === 1 ? "left" : "center", wrapText: true };
    if (index % 2) fill(cell, "FFF1F3F9");
  });
  row.getCell(2).numFmt = "@";
}

function summarySheet(book: ExcelJS.Workbook, report: CourseReport, generated: Date) {
  const sheet = book.addWorksheet("Situație semestrială", {
    views: [{ state: "frozen", xSplit: 2, ySplit: 6 }],
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      printTitlesRow: "1:6" },
  });
  sheet.columns = [34, 18, 14, 16, 13, 17, 16, 13, 18, 16, 16, 28].map((width) => ({ width }));
  title(sheet, report.course, 12);
  title(sheet, `An universitar: ${report.academicYear ?? "Neconfirmat"} · Semestrul: ${report.semester ?? "Neconfirmat"}`, 12);
  title(sheet, `Perioada: ${periodName(report.period)} · Generat: ${localTime.format(generated)}`, 12);
  title(sheet, report.allowed === null ? "Regulă de prezență neconfirmată" :
    `Absențe permise: ${report.allowed} · Prag calculat separat pentru fiecare semigrupă`, 12);
  title(sheet, report.periodEnded ? "Situația finală așteaptă confirmarea." :
    report.periodEnded === false ? "Situație curentă" : "Perioadă sau regulă neconfirmată", 12);
  header(sheet.addRow(reportHeaders));
  const labels = reportLabels(report.periodEnded);
  for (const group of report.groups) {
    for (const student of group.students) {
      const state = situation(student, report.periodEnded);
      const row = sheet.addRow([...reportValues(student, group.name), labels[state]]);
      formatStudent(row, row.number);
      fill(row.getCell(12), statusColors[state]);
    }
  }
  sheet.autoFilter = `A6:L${sheet.rowCount}`;
}

function detailSheet(book: ExcelJS.Workbook, report: CourseReport) {
  const sheet = book.addWorksheet("Prezențe pe laborator", {
    views: [{ state: "frozen", xSplit: 3, ySplit: 2 }],
    pageSetup: { orientation: "landscape", paperSize: 9, scale: 65, printTitlesRow: "1:2",
      margins: { top: 0.3, bottom: 0.3, left: 0.25, right: 0.25, header: 0.1, footer: 0.1 } },
  });
  // Each print block fits one landscape page and repeats only its own subgroup dates.
  const datesPerPage = 9;
  const studentsPerPage = 20;
  sheet.columns = [32, 18, 14, ...Array<number>(datesPerPage).fill(16)].map((width) => ({ width }));
  title(sheet, `${report.course} · ${periodName(report.period)}`, 8);
  const key = sheet.addRow(Object.values(legend).filter(([code]) => code !== legend.clarification[0])
    .map(([code, name]) => `${code} · ${name}`));
  if (report.groups.some((group) => group.meetings.some((m) => m.active))) {
    key.getCell(6).value = "— · Sesiune activă";
    sheet.mergeCells(2, 6, 2, 8);
  }
  key.height = 24;
  key.eachCell((cell, index) => {
    fill(cell, index <= 5 ? Object.values(legend)[index - 1][2] : "FFF1F3F9");
    cell.font = { bold: true };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });
  let block = 0;
  for (const group of report.groups) {
    for (let d = 0; d < Math.max(1, group.meetings.length); d += datesPerPage) {
      const meetings = group.meetings.slice(d, d + datesPerPage);
      const columns = [...reportHeaders.slice(0, 3), ...meetings.map((m) => localTime.format(m.starts_at).replace(", ", " "))];
      for (let s = 0; s < Math.max(1, group.students.length); s += studentsPerPage) {
        if (block) sheet.lastRow!.addPageBreak();
        block++;
        const students = group.students.slice(s, s + studentsPerPage);
        const info = meetings.length ? `Laboratoare ${d + 1}–${d + meetings.length}` : "Fără laboratoare ținute";
        title(sheet, `Semigrupa ${group.name} · ${info}`, Math.max(5, columns.length));
        const first = sheet.rowCount + 1;
        const rows = students.map((student) => {
          const states = new Map(student.entries.map((entry) => [entry.meeting, entry.status]));
          return [student.name, student.matriculation ?? "—", group.name, ...meetings.map((meeting) => {
            const status = states.get(meeting.id);
            if (!status) throw new Error("Missing attendance outcome");
            return status === "open" ? "—" : legend[status][0];
          })];
        });
        if (!rows.length) {
          header(sheet.addRow(columns));
          sheet.addRow(["Fără studenți"]);
          continue;
        }
        sheet.addTable({
          name: `Laboratoare${block}`, ref: `A${first}`, headerRow: true,
          columns: columns.map((name) => ({ name, filterButton: true })), rows,
        });
        header(sheet.getRow(first));
        rows.forEach((values, index) => {
          const row = sheet.getRow(first + index + 1);
          formatStudent(row, index);
          values.slice(3).forEach((value, i) => {
            const color = Object.values(legend).find(([code]) => code === value)?.[2];
            if (color) fill(row.getCell(i + 4), color);
          });
        });
      }
    }
  }
}

export async function buildWorkbook(report: CourseReport, generated = new Date()) {
  const book = new ExcelJS.Workbook();
  book.created = generated;
  summarySheet(book, report, generated);
  detailSheet(book, report);
  return book.xlsx.writeBuffer();
}
