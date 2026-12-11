export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const MAX_WORKBOOK_BYTES = 1024 * 1024;
export const MAX_ROSTER_ROWS = 500;

export type RosterIssue = { row?: number; message: string };

export type RosterEntry = {
  source_row: number;
  matriculation_number: string;
  full_name: string;
  email: string;
  subgroup: 1 | 2;
};

export type RosterList = {
  entries: Array<{
    matriculationNumber: string;
    fullName: string;
    group: string;
    linked: boolean;
  }>;
};
