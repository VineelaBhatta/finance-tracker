import type { ValueTransformer } from 'typeorm';

/**
 * Money is stored as integer minor units (paise/cents) in a bigint column.
 * Postgres returns bigint as a string, so convert to a number on read.
 * Safe because amounts are capped well below Number.MAX_SAFE_INTEGER (see MAX_MINOR_UNITS).
 */
export const bigintToNumber: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value == null ? value : Number(value)),
};

/** 10 billion in major units, expressed in minor units (x100). */
export const MAX_MINOR_UNITS = 1_000_000_000_000;
