/** Number of minor-unit digits for a currency (2 for INR/USD, 0 for JPY). */
export function minorDigits(currency: string): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits ?? 2
}

/** Formats integer minor units (paise/cents) for display, e.g. 11000000 INR -> ₹1,10,000.00 */
export function formatMoney(minor: number, currency: string): string {
  const d = minorDigits(currency)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(minor / 10 ** d)
}

/**
 * Parses what a user typed ("1,200.50") into integer minor units (120050) using integer
 * arithmetic only, so no floating-point error can creep in. Returns null if invalid.
 */
export function parseToMinor(input: string, currency: string): number | null {
  const d = minorDigits(currency)
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(input.trim().replace(/,/g, ''))
  if (!m) return null
  const [, sign, whole, frac = ''] = m
  if (frac.length > d) return null
  const fracMinor = d === 0 ? 0 : Number(frac.padEnd(d, '0'))
  const minor = Number(whole) * 10 ** d + fracMinor
  if (!Number.isSafeInteger(minor)) return null
  return sign ? -minor : minor
}

/** Minor units as a plain editable string for form inputs, e.g. 120050 -> "1200.50". */
export function minorToInput(minor: number, currency: string): string {
  const d = minorDigits(currency)
  const abs = Math.abs(minor)
  if (d === 0) return String(abs)
  const s = String(abs).padStart(d + 1, '0')
  return `${s.slice(0, -d)}.${s.slice(-d)}`
}

/** Short amounts for chart axes, e.g. 1500000 paise -> ₹15K, 12000000000 -> ₹12Cr. */
export function formatCompact(minor: number, currency: string): string {
  const d = minorDigits(currency)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(minor / 10 ** d)
}

/** Whole-unit amount for estimates, where paise would be false precision: 11382511 paise -> ₹1,13,825. */
export function formatWhole(minor: number, currency: string): string {
  const d = minorDigits(currency)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(minor / 10 ** d))
}
