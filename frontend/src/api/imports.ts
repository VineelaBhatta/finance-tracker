import { api } from './client'

export type DateFormat = 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD-MM-YYYY' | 'DD-MMM-YYYY'
export const DATE_FORMATS: DateFormat[] = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD-MM-YYYY', 'DD-MMM-YYYY']

export interface ColumnMapping {
  dateColumn: string
  descriptionColumn: string
  dateFormat: DateFormat
  amountMode: 'single' | 'debit_credit'
  amountColumn?: string
  debitColumn?: string
  creditColumn?: string
  invertSign?: boolean
}

export interface RowError {
  line: number
  message: string
}
export interface ParsedRow {
  line: number
  date: string
  amount: number
  description: string
}

export interface PreviewResult {
  headers: string[]
  rowCount: number
  sample: Record<string, string>[]
  suggestedMapping: ColumnMapping | null
  parsed?: { rows: ParsedRow[]; errors: RowError[]; validCount: number; errorCount: number }
}

export type ImportStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'rolled_back'

export interface ImportRecord {
  id: string
  accountId: string
  filename: string
  status: ImportStatus
  totalRows: number
  importedCount: number
  duplicateCount: number
  errorCount: number
  errors: RowError[]
  failureReason: string | null
  createdAt: string
  completedAt: string | null
}

function form(file: File, accountId: string, mapping?: ColumnMapping) {
  const data = new FormData()
  data.append('accountId', accountId)
  if (mapping) data.append('mapping', JSON.stringify(mapping))
  data.append('file', file) // the file goes last so the other fields are available when it is parsed
  return data
}

export const previewImport = (file: File, accountId: string, mapping?: ColumnMapping) =>
  api<PreviewResult>('/imports/preview', { method: 'POST', body: form(file, accountId, mapping) })
export const createImport = (file: File, accountId: string, mapping: ColumnMapping) =>
  api<ImportRecord>('/imports', { method: 'POST', body: form(file, accountId, mapping) })
export const listImports = () => api<ImportRecord[]>('/imports')
export const rollbackImport = (id: string) =>
  api<{ deleted: number }>(`/imports/${id}/rollback`, { method: 'POST' })
