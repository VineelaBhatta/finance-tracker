import { BadRequestException } from '@nestjs/common';
import { parse } from 'csv-parse/sync';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 20_000;

/** Reads a CSV into header names and one record per row. Handles BOMs and comma, semicolon or tab separators. */
export function readCsv(buffer: Buffer): { headers: string[]; records: Record<string, string>[] } {
  let headers: string[] = [];
  let records: Record<string, string>[];
  try {
    records = parse(buffer, {
      columns: (header: string[]) => {
        headers = header.map((h) => h.trim());
        return headers;
      },
      skip_empty_lines: true,
      trim: true,
      bom: true,
      relax_column_count: true,
      delimiter: [',', ';', '\t'],
    });
  } catch (err) {
    throw new BadRequestException(`Could not read the CSV file: ${err instanceof Error ? err.message : 'invalid format'}`);
  }
  if (headers.length < 2 || headers.every((h) => !h)) {
    throw new BadRequestException('The first row must be a header with at least two column names');
  }
  if (records.length === 0) throw new BadRequestException('The file has a header but no data rows');
  if (records.length > MAX_ROWS) throw new BadRequestException(`The file has more than ${MAX_ROWS} rows`);
  return { headers, records };
}
