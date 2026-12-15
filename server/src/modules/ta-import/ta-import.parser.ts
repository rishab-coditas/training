import ExcelJS from 'exceljs';
import { parse as parseCsv } from 'csv-parse/sync';
import {
  CANONICAL_FIELDS,
  FileTooLargeError,
  MAX_FILE_BYTES,
  MAX_ROWS,
  MissingColumnsError,
  REQUIRED_FIELDS,
  UnsupportedFileError,
  type CanonicalField,
  type RawRow,
} from './ta-import.types';

export { MissingColumnsError, UnsupportedFileError };

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const ALIASES: Record<CanonicalField, string[]> = {
  candidate_id: ['candidate_id', 'candidate id', 'candidateid', 'id'],
  full_name: ['full_name', 'name', 'candidate name', 'fullname'],
  phone: ['phone', 'mobile', 'phone number', 'mobile number', 'contact'],
  email: ['email', 'email id', 'mail', 'e-mail'],
  interview_date: ['interview_date', 'date', 'interview date'],
  round: ['round', 'level', 'round type'],
  start_time: ['start_time', 'start', 'start time', 'from'],
  end_time: ['end_time', 'end', 'end time', 'to'],
  panel: ['panel', 'interviewer', 'panel name'],
};

const LOOKUP = new Map<string, CanonicalField>();
for (const field of CANONICAL_FIELDS) for (const a of ALIASES[field]) LOOKUP.set(key(a), field);

/** Maps each recognised header to its canonical name. Throws when required columns are missing. */
export function mapHeaders(headers: string[]): Record<string, CanonicalField> {
  const map: Record<string, CanonicalField> = {};
  for (const h of headers) {
    const field = LOOKUP.get(key(String(h ?? '')));
    if (field && !Object.values(map).includes(field)) map[h] = field;
  }
  const found = new Set(Object.values(map));
  const missing = REQUIRED_FIELDS.filter((f) => !found.has(f));
  if (missing.length) throw new MissingColumnsError(missing);
  return map;
}

/** Turns a header row plus value rows into canonical RawRows, skipping blank rows. */
export function rowsFromTable(header: string[], values: unknown[][]): RawRow[] {
  const map = mapHeaders(header);
  const rows: RawRow[] = [];
  for (const v of values) {
    const row: RawRow = {};
    header.forEach((h, i) => {
      const field = map[h];
      if (!field) return;
      const cell = v[i];
      row[field] = typeof cell === 'string' ? cell.trim() : cell;
    });
    if (Object.values(row).some((x) => x !== undefined && x !== null && x !== '')) rows.push(row);
  }
  if (rows.length > MAX_ROWS) throw new FileTooLargeError(`more than ${MAX_ROWS} rows`);
  return rows;
}

function excelCell(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value;
  if (typeof value === 'object') {
    if ('result' in value) return excelCell(value.result as ExcelJS.CellValue);
    if ('text' in value) return String(value.text);
    if ('richText' in value) return value.richText.map((r) => r.text).join('');
    if ('hyperlink' in value) return String((value as { hyperlink: string }).hyperlink);
    return '';
  }
  return value;
}

export async function parseSpreadsheet(buffer: Buffer, filename: string): Promise<RawRow[]> {
  if (buffer.length > MAX_FILE_BYTES) throw new FileTooLargeError('over 5 MB');
  const ext = filename.toLowerCase().split('.').pop();

  if (ext === 'csv') {
    const records = parseCsv(buffer, { bom: true, skip_empty_lines: true, relax_column_count: true }) as string[][];
    const [header, ...values] = records;
    if (!header) throw new MissingColumnsError(REQUIRED_FIELDS);
    return rowsFromTable(header, values);
  }

  if (ext === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    // exceljs' Buffer typing predates Node 22's generic Buffer.
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new MissingColumnsError(REQUIRED_FIELDS);
    const table: unknown[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const cells: unknown[] = [];
      for (let c = 1; c <= ws.columnCount; c++) cells.push(excelCell(row.getCell(c).value));
      table.push(cells);
    });
    const [header, ...values] = table;
    if (!header) throw new MissingColumnsError(REQUIRED_FIELDS);
    return rowsFromTable(
      header.map((h) => String(h ?? '')),
      values,
    );
  }

  throw new UnsupportedFileError(filename);
}

/** A blank template with the agreed headers and one example row. */
export async function buildTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Schedule');
  ws.addRow([...CANONICAL_FIELDS]);
  ws.addRow([
    'CAND-001',
    'Asha Rao',
    '9876543210',
    'asha@example.com',
    '2026-12-15',
    'LVL1',
    '10:00',
    '11:00',
    'Panel A',
  ]);
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => (c.width = 18));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
