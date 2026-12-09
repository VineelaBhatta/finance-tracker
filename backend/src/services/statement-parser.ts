import { createHash } from 'node:crypto';
import { MAX_MINOR_UNITS } from '../entities/money.transformer.js';

export const DATE_FORMATS = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD-MM-YYYY', 'DD-MMM-YYYY'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
export const AMOUNT_MODES = ['single', 'debit_credit'] as const;
export type AmountMode = (typeof AMOUNT_MODES)[number];

/** Tells the parser which CSV column holds what. Banks all format statements differently. */
export interface ColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  dateFormat: DateFormat;
  amountMode: AmountMode;
  /** single: one signed column (negative = money out). */
  amountColumn?: string;
  /** debit_credit: two columns holding positive numbers. */
  debitColumn?: string;
  creditColumn?: string;
  /** For statements where a positive number means money spent (e.g. credit cards). */
  invertSign?: boolean;
}

export interface ParsedRow {
  line: number;
  date: string;
  amount: number;
  description: string;
}
export interface RowError {
  line: number;
  message: string;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Number of minor-unit digits for a currency (2 for INR/USD, 0 for JPY). */
export function minorDigits(currency: string): number {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** Parses a date in the given format into 'YYYY-MM-DD'. Returns null for anything that isn't a real date. */
export function parseDate(text: string, format: DateFormat): string | null {
  const t = text.trim();
  let y: number, m: number, d: number;
  let match: RegExpExecArray | null;
  switch (format) {
    case 'YYYY-MM-DD':
      if (!(match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/.exec(t))) return null;
      [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
      break;
    case 'DD/MM/YYYY':
      if (!(match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) return null;
      [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
      break;
    case 'MM/DD/YYYY':
      if (!(match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) return null;
      [m, d, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
      break;
    case 'DD-MM-YYYY':
      if (!(match = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(t))) return null;
      [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
      break;
    case 'DD-MMM-YYYY': {
      if (!(match = /^(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{4})$/.exec(t))) return null;
      const month = MONTHS.indexOf(match[2].toLowerCase());
      if (month < 0) return null;
      [d, m, y] = [Number(match[1]), month + 1, Number(match[3])];
      break;
    }
  }
  const check = new Date(Date.UTC(y, m - 1, d));
  const real = check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
  if (!real || y < 1900 || y > 2100) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Parses text like "1,200.50", "-₹450", "(1200.50)" or "+3" into integer minor units using integer
 * arithmetic only. Returns null when it isn't a clean amount.
 */
export function parseAmountToMinor(text: string, digits = 2): number | null {
  let t = text.trim();
  if (!t) return null;
  let negative = false;
  if (/^\(.*\)$/.test(t)) {
    negative = true;
    t = t.slice(1, -1);
  }
  t = t.replace(/[₹$€£\s,]|inr|usd|rs\.?/gi, '');
  if (t.startsWith('-')) {
    negative = true;
    t = t.slice(1);
  } else if (t.startsWith('+')) {
    t = t.slice(1);
  }
  const m = /^(\d+)(?:\.(\d+))?$/.exec(t);
  if (!m) return null;
  const frac = m[2] ?? '';
  if (frac.length > digits) return null;
  const minor = Number(m[1]) * 10 ** digits + (digits === 0 ? 0 : Number(frac.padEnd(digits, '0')));
  if (!Number.isSafeInteger(minor) || minor > MAX_MINOR_UNITS) return null;
  return negative ? -minor : minor;
}

/** Guesses the date format from sample values. Defaults to day-first, the common Indian format. */
export function guessDateFormat(samples: string[]): DateFormat {
  const values = samples.map((s) => s.trim()).filter(Boolean);
  if (values.some((v) => /^\d{4}-\d{1,2}-\d{1,2}/.test(v))) return 'YYYY-MM-DD';
  if (values.some((v) => /^\d{1,2}[- ][A-Za-z]{3}[- ]\d{4}$/.test(v))) return 'DD-MMM-YYYY';
  if (values.some((v) => /^\d{1,2}-\d{1,2}-\d{4}$/.test(v))) return 'DD-MM-YYYY';
  const slashed = values.map((v) => /^(\d{1,2})\/(\d{1,2})\/\d{4}$/.exec(v)).filter((m) => m !== null);
  if (slashed.some((m) => Number(m[1]) > 12)) return 'DD/MM/YYYY';
  if (slashed.some((m) => Number(m[2]) > 12)) return 'MM/DD/YYYY';
  return 'DD/MM/YYYY';
}

/** Suggests a column mapping from header names and a few sample rows. Returns null if it can't find the basics. */
export function guessMapping(headers: string[], sampleRows: Record<string, string>[]): ColumnMapping | null {
  const find = (re: RegExp, exclude: RegExp = /^$/) => headers.find((h) => re.test(h) && !exclude.test(h));
  const dateColumn = find(/date|\bdt\b/i, /value|balance/i) ?? find(/date|\bdt\b/i);
  const descriptionColumn = find(/desc|narration|particular|detail|remark|memo|payee|reference/i);
  if (!dateColumn || !descriptionColumn) return null;

  const debitColumn = find(/debit|withdraw|\bdr\b/i);
  const creditColumn = find(/credit|deposit|\bcr\b/i);
  const amountColumn = find(/^amount|\bamt\b|^value$/i, /balance/i);

  const base = {
    dateColumn,
    descriptionColumn,
    dateFormat: guessDateFormat(sampleRows.map((r) => r[dateColumn] ?? '')),
  };
  if (debitColumn && creditColumn) return { ...base, amountMode: 'debit_credit', debitColumn, creditColumn };
  if (amountColumn) return { ...base, amountMode: 'single', amountColumn };
  return null;
}

/** Converts one raw CSV record to a normalised row, or explains why it can't be imported. */
export function parseRow(
  record: Record<string, string>,
  line: number,
  mapping: ColumnMapping,
  digits: number,
): ParsedRow | RowError {
  const date = parseDate(record[mapping.dateColumn] ?? '', mapping.dateFormat);
  if (!date) return { line, message: `Invalid date "${record[mapping.dateColumn] ?? ''}" (expected ${mapping.dateFormat})` };

  const description = (record[mapping.descriptionColumn] ?? '').replace(/\s+/g, ' ').trim().slice(0, 255);
  if (!description) return { line, message: 'Missing description' };

  let amount: number | null;
  if (mapping.amountMode === 'single') {
    const raw = record[mapping.amountColumn ?? ''] ?? '';
    amount = parseAmountToMinor(raw, digits);
    if (amount === null) return { line, message: `Invalid amount "${raw}"` };
    if (mapping.invertSign) amount = -amount;
  } else {
    const debitRaw = (record[mapping.debitColumn ?? ''] ?? '').trim();
    const creditRaw = (record[mapping.creditColumn ?? ''] ?? '').trim();
    const debit = debitRaw ? parseAmountToMinor(debitRaw, digits) : 0;
    const credit = creditRaw ? parseAmountToMinor(creditRaw, digits) : 0;
    if (debit === null) return { line, message: `Invalid debit amount "${debitRaw}"` };
    if (credit === null) return { line, message: `Invalid credit amount "${creditRaw}"` };
    if (debit && credit) return { line, message: 'Row has both a debit and a credit' };
    amount = credit ? Math.abs(credit) : -Math.abs(debit);
  }
  if (amount === 0) return { line, message: 'Amount is zero' };
  return { line, date, amount, description };
}

export const isRowError = (r: ParsedRow | RowError): r is RowError => 'message' in r;

/**
 * Fingerprint used to detect rows already imported. The occurrence number (0 for the first identical
 * row in a file, 1 for the second, ...) keeps two genuinely identical purchases on one day distinct,
 * while re-importing the same file produces the same hashes.
 */
export function dedupeHash(accountId: string, row: Pick<ParsedRow, 'date' | 'amount' | 'description'>, occurrence: number) {
  const normalised = row.description.toLowerCase().replace(/\s+/g, ' ').trim();
  return createHash('sha256')
    .update(`${accountId}|${row.date}|${row.amount}|${normalised}|${occurrence}`)
    .digest('hex');
}

/** Assigns each row its dedupe hash, counting repeats of identical rows within the file. */
export function withHashes(accountId: string, rows: ParsedRow[]): (ParsedRow & { hash: string })[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const key = `${row.date}|${row.amount}|${row.description.toLowerCase()}`;
    const occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    return { ...row, hash: dedupeHash(accountId, row, occurrence) };
  });
}

/** Parses every CSV record with the mapping, splitting good rows from rows that need attention. */
export function parseRows(records: Record<string, string>[], mapping: ColumnMapping, digits: number) {
  const rows: ParsedRow[] = [];
  const errors: RowError[] = [];
  records.forEach((record, i) => {
    const result = parseRow(record, i + 2, mapping, digits); // line 1 is the header
    if (isRowError(result)) errors.push(result);
    else rows.push(result);
  });
  return { rows, errors };
}
