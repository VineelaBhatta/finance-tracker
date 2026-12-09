import { describe, expect, it } from 'vitest'
import { percentChange, resolvePeriod } from './period'

const mid = new Date(2026, 11, 9) // 9 Dec 2026

describe('resolvePeriod', () => {
  it('covers whole calendar periods', () => {
    expect(resolvePeriod('this-month', mid)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(resolvePeriod('last-month', mid)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(resolvePeriod('last-3-months', mid)).toEqual({ from: '2026-10-01', to: '2026-12-31' })
    expect(resolvePeriod('this-year', mid)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
  it('handles January (previous month is last year) and leap-year February', () => {
    const jan = new Date(2027, 0, 15)
    expect(resolvePeriod('last-month', jan)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(resolvePeriod('last-3-months', jan)).toEqual({ from: '2026-11-01', to: '2027-01-31' })
    expect(resolvePeriod('this-month', new Date(2028, 1, 10))).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})

describe('percentChange', () => {
  it('computes and rounds', () => {
    expect(percentChange(150, 100)).toBe(50)
    expect(percentChange(50, 100)).toBe(-50)
    expect(percentChange(101, 300)).toBe(-66)
  })
  it('returns null when there is nothing to compare with', () => {
    expect(percentChange(100, 0)).toBeNull()
    expect(percentChange(0, 0)).toBeNull()
  })
})
