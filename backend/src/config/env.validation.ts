import { Transform, plainToInstance } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength, validateSync } from 'class-validator';

export class EnvironmentVariables {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: string = 'development';

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @IsString()
  POSTGRES_HOST!: string;

  @IsInt()
  POSTGRES_PORT!: number;

  @IsString()
  POSTGRES_USER!: string;

  @IsString()
  POSTGRES_PASSWORD!: string;

  @IsString()
  POSTGRES_DB!: string;

  @IsString()
  REDIS_HOST: string = 'localhost';

  @IsInt()
  @Min(1)
  @Max(65535)
  REDIS_PORT: number = 6379;

  /** Redis database number (0-15). Lets several environments share one Redis without sharing a job queue. */
  @IsInt()
  @Min(0)
  @Max(15)
  REDIS_DB: number = 0;

  /** Browser origin(s) allowed to call the API, comma-separated. */
  @IsString()
  CORS_ORIGIN: string = 'http://localhost:5173';

  /** Enables the public "Try the demo" sign-in, which creates a throwaway account with sample data. */
  @Transform(({ obj }) => obj.DEMO_ENABLED === 'true' || obj.DEMO_ENABLED === true)
  @IsBoolean()
  DEMO_ENABLED: boolean = false;

  /** Path the refresh cookie is sent to. Behind a reverse proxy this must include the proxy prefix, e.g. /api/auth. */
  @IsString()
  COOKIE_PATH: string = '/auth';

  /** Send the refresh cookie over HTTPS only. Defaults to true in production. */
  @IsOptional()
  @Transform(({ obj }) => (obj.COOKIE_SECURE === undefined ? undefined : obj.COOKIE_SECURE === 'true' || obj.COOKIE_SECURE === true))
  @IsBoolean()
  COOKIE_SECURE?: boolean;

  /** Use "none" only when the frontend and API are on different sites (requires HTTPS). */
  @IsIn(['lax', 'strict', 'none'])
  COOKIE_SAMESITE: 'lax' | 'strict' | 'none' = 'lax';

  /** How many reverse proxies sit in front of the API (0 = none). Needed so rate limits use each visitor's real IP. */
  @IsInt()
  @Min(0)
  @Max(5)
  TRUST_PROXY: number = 0;

  /** Where uploaded statements are kept until their import job finishes. */
  @IsString()
  UPLOAD_DIR: string = './uploads';

  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET!: string;

  // Used as the HMAC key when hashing refresh tokens before they are stored.
  @IsString()
  @MinLength(32)
  JWT_REFRESH_SECRET!: string;

  @IsString()
  JWT_ACCESS_TTL: string = '15m';

  @IsInt()
  @Min(1)
  @Max(90)
  JWT_REFRESH_TTL_DAYS: number = 7;
}

export function validateEnv(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    throw new Error(`Invalid environment variables:\n${errors.toString()}`);
  }
  return validated;
}
