import 'reflect-metadata';
import { validateEnv } from './env.validation.js';

const base = {
  POSTGRES_HOST: 'localhost',
  POSTGRES_PORT: '5432',
  POSTGRES_USER: 'u',
  POSTGRES_PASSWORD: 'p',
  POSTGRES_DB: 'd',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

describe('validateEnv', () => {
  it('applies defaults and coerces numbers', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.POSTGRES_PORT).toBe(5432);
  });

  it('defaults the Redis database and CORS origin', () => {
    const env = validateEnv(base);
    expect(env.REDIS_DB).toBe(0);
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173');
  });

  it('rejects an out-of-range Redis database', () => {
    expect(() => validateEnv({ ...base, REDIS_DB: '99' })).toThrow(/Invalid environment variables/);
  });

  it('rejects a short JWT secret', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(
      /Invalid environment variables/,
    );
  });

  it('rejects a missing required variable', () => {
    const { POSTGRES_DB: _omit, ...rest } = base;
    expect(() => validateEnv(rest)).toThrow(/Invalid environment variables/);
  });
});
