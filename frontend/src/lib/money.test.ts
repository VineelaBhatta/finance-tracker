import { describe, expect, it } from 'vitest'
import { formatCompact, formatMoney, formatWhole, minorToInput, parseToMinor } from './money'

describe('parseToMinor', () => {
  it('converts decimals exactly, with no float error', () => {
    expect(parseToMinor('1200.50', 'INR')).toBe(120050)
    expect(parseToMinor('0.1', 'INR')).toBe(10)
    expect(parseToMinor('19.99', 'USD')).toBe(1999) // 19.99 * 100 === 1998.9999999999998 in floats
    expect(parseToMinor('1,00,000', 'INR')).toBe(10000000)
    expect(parseToMinor('5', 'INR')).toBe(500)
  })
  it('handles negatives and zero-decimal currencies', () => {
    expect(parseToMinor('-3.25', 'INR')).toBe(-325)
    expect(parseToMinor('500', 'JPY')).toBe(500)
  })
  it('rejects bad input and too many decimals', () => {
    expect(parseToMinor('', 'INR')).toBeNull()
    expect(parseToMinor('abc', 'INR')).toBeNull()
    expect(parseToMinor('1.234', 'INR')).toBeNull()
    expect(parseToMinor('1.5', 'JPY')).toBeNull()
    expect(parseToMinor('1e5', 'INR')).toBeNull()
  })
})

describe('formatMoney / minorToInput', () => {
  it('formats with Indian grouping', () => {
    expect(formatMoney(11000000, 'INR')).toBe('₹1,10,000.00')
    expect(formatMoney(-120050, 'INR')).toBe('-₹1,200.50')
  })
  it('round-trips through the input string', () => {
    expect(minorToInput(120050, 'INR')).toBe('1200.50')
    expect(minorToInput(5, 'INR')).toBe('0.05')
    expect(parseToMinor(minorToInput(5, 'INR'), 'INR')).toBe(5)
  })
})

describe('formatCompact', () => {
  it('shortens large amounts for axes', () => {
    expect(formatCompact(1_500_000, 'INR')).toMatch(/15K/)
    expect(formatCompact(0, 'INR')).toMatch(/0/)
    expect(formatCompact(-1_500_000, 'INR')).toMatch(/-.*15K/)
  })
})

describe('formatWhole', () => {
  it('rounds an estimate to whole rupees', () => {
    expect(formatWhole(11382511, 'INR')).toBe('₹1,13,825')
    expect(formatWhole(11382550, 'INR')).toBe('₹1,13,826')
    expect(formatWhole(0, 'INR')).toBe('₹0')
  })
})
