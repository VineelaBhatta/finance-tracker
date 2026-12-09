/**
 * Pure helpers for exporting transactions as CSV that opens cleanly in Excel and Google Sheets.
 */

/**
 * Cells that begin with = + - @ (or a tab/CR) can be executed as formulas by spreadsheet software, so text
 * that came from a bank statement could run code on the person who opens the export (CSV injection).
 * Prefixing a single quote makes it plain text. Only use this for free text, never for numbers (see Cell).
 */
export function escapeCell(value: string): string {
  let text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Integer minor units to a plain decimal string with exact integer maths: -120050 (2 digits) -> "-1200.50". */
export function formatMinor(minor: number, digits: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  if (digits === 0) return `${sign}${abs}`;
  const padded = String(abs).padStart(digits + 1, '0');
  return `${sign}${padded.slice(0, -digits)}.${padded.slice(-digits)}`;
}

/** A byte-order mark so Excel reads the file as UTF-8 (₹, accents). Written as an escape, never as an invisible character. */
const BOM = String.fromCharCode(0xfeff);

/**
 * A cell is free text (guarded against formula injection) or a `{ number }` we formatted ourselves,
 * which is written as-is so a negative amount stays a real number that spreadsheets can sum.
 */
export type Cell = string | { number: string };

const render = (cell: Cell) => (typeof cell === 'string' ? escapeCell(cell) : cell.number);

export function toCsv(header: string[], rows: Cell[][]): string {
  const lines = [header.map(escapeCell), ...rows.map((r) => r.map(render))];
  return `${BOM}${lines.map((l) => l.join(',')).join('\r\n')}\r\n`; // CRLF line ends per the CSV standard
}
