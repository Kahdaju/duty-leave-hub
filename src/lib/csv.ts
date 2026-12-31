/**
 * Small CSV reader for personnel imports.
 *
 * Handles the usual CSV wrinkles: a UTF-8 BOM, quoted fields, commas inside
 * quotes, escaped quotes (""), CRLF/LF line endings and trailing blank lines.
 *
 * `parsePersonnelCsv` then maps the rows to `{ name, role }`:
 * - if the first row looks like a header (a "name"-like column, optionally a
 *   "role"/"rank"-like column), it is used to find the columns and skipped;
 * - otherwise the first column is taken as the name and the second as the role.
 */
export interface CsvImportRow {
  name: string;
  role: string | null;
}

export interface CsvImportIssue {
  /** 1-based line number in the original text. */
  line: number;
  reason: string;
  raw: string;
}

export interface CsvImportResult {
  rows: CsvImportRow[];
  issues: CsvImportIssue[];
  /** True when a header row was recognised and used to map the columns. */
  headerUsed: boolean;
}

const MAX_NAME = 80;
const MAX_ROLE = 80;

const NAME_HEADERS = ["name", "full name", "fullname", "personnel", "person", "staff", "officer"];
const ROLE_HEADERS = ["role", "rank", "position", "appointment", "title", "designation", "post"];

/** Split CSV text into rows of trimmed cells. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.map((cells) => cells.map((cell) => cell.trim()));
}

/** Parse CSV text into personnel rows, collecting anything that was skipped. */
export function parsePersonnelCsv(text: string): CsvImportResult {
  const rows = parseCsv(text)
    .map((cells, index) => ({ cells, line: index + 1 }))
    .filter(({ cells }) => cells.some((cell) => cell !== ""));

  if (rows.length === 0) return { rows: [], issues: [], headerUsed: false };

  const headerCells = rows[0].cells.map((cell) => cell.toLowerCase());
  const nameHeader = headerCells.findIndex((cell) => NAME_HEADERS.includes(cell));
  const roleHeader = headerCells.findIndex((cell) => ROLE_HEADERS.includes(cell));
  const headerUsed = nameHeader !== -1;

  // With no recognised header, fall back to: first column = name, second = role.
  const nameIndex = headerUsed ? nameHeader : 0;
  const roleIndex = roleHeader !== -1 ? roleHeader : headerUsed ? -1 : 1;
  const dataRows = headerUsed ? rows.slice(1) : rows;

  const people: CsvImportRow[] = [];
  const issues: CsvImportIssue[] = [];

  for (const { cells, line } of dataRows) {
    const name = (cells[nameIndex] ?? "").trim();
    const roleCell = roleIndex >= 0 ? (cells[roleIndex] ?? "").trim() : "";

    if (!name) {
      issues.push({
        line,
        reason: "No name in this row",
        raw: cells.filter(Boolean).join(", ").slice(0, 80),
      });
      continue;
    }
    if (name.length > MAX_NAME) {
      issues.push({
        line,
        reason: `Name is longer than ${MAX_NAME} characters`,
        raw: name.slice(0, 60) + "…",
      });
      continue;
    }

    people.push({ name, role: roleCell ? roleCell.slice(0, MAX_ROLE) : null });
  }

  return { rows: people, issues, headerUsed };
}
