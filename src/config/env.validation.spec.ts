import 'reflect-metadata';
import { validateEnv } from './env.validation.js';

const base = {
  POSTGRES_HOST: 'localhost',
  POSTGRES_PORT: '5432',
  POSTGRES_USER: 'u',
  POSTGRES_PASSWORD: 'p',
  POSTGRES_DB: 'd',
};

describe('validateEnv', () => {
  it('applies defaults and coerces numbers', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.POSTGRES_PORT).toBe(5432);
  });

  it('rejects a missing required variable', () => {
    const { POSTGRES_DB: _omit, ...rest } = base;
    expect(() => validateEnv(rest)).toThrow(/Invalid environment variables/);
  });
});
