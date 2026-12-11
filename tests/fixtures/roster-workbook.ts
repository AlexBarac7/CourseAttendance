import { strToU8, zipSync } from "fflate";

type Cell = string | number;

const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const header = ["Nr. crt.", "Nr. matricol", "Nume și prenume", "Semigrupă", "E-mail"];

function escapeXml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function rosterWorkbook(rows: Cell[][], extraSheet = false) {
  const sheets = extraSheet ? [1, 2] : [1];
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheets.map((id) => `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") +
      '</Types>',
    ),
    "_rels/.rels": strToU8(
      `<Relationships xmlns="${packageRelationships}"><Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<workbook xmlns="${spreadsheet}" xmlns:r="${relationships}"><sheets>` +
      sheets.map((id) => `<sheet name="Roster ${id}" sheetId="${id}" r:id="rId${id}"/>`).join("") +
      "</sheets></workbook>",
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<Relationships xmlns="${packageRelationships}">` +
      sheets.map((id) => `<Relationship Id="rId${id}" Type="${relationships}/worksheet" Target="worksheets/sheet${id}.xml"/>`).join("") +
      "</Relationships>",
    ),
  };

  const cells = [header, ...rows].map((row, index) => {
    const rowNumber = index + 1;
    const values = row.map((value, column) => {
      const address = `${String.fromCharCode(65 + column)}${rowNumber}`;
      return typeof value === "number"
        ? `<c r="${address}"><v>${value}</v></c>`
        : `<c r="${address}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
    });
    return `<row r="${rowNumber}">${values.join("")}</row>`;
  }).join("");
  for (const id of sheets) {
    files[`xl/worksheets/sheet${id}.xml`] = strToU8(
      `<worksheet xmlns="${spreadsheet}"><sheetData>${cells}</sheetData></worksheet>`,
    );
  }
  return Buffer.from(zipSync(files));
}
