import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { vi } from 'vitest';

describe('Deployment settings (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const email = `e2e-config-${Date.now()}@example.com`;

  beforeAll(async () => {
    // As behind a reverse proxy on another domain: custom cookie path, https-only cookie, two allowed origins.
    vi.stubEnv('COOKIE_PATH', '/api/auth');
    vi.stubEnv('COOKIE_SECURE', 'true');
    vi.stubEnv('COOKIE_SAMESITE', 'none');
    vi.stubEnv('CORS_ORIGIN', 'https://app.example.com, https://demo.example.com');
    // AppModule reads the environment when it is first imported, so import it only after stubbing.
    const { AppModule } = await import('./../src/app.module.js');
    const { configureApp } = await import('./../src/app.setup.js');
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
  });
  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = $1', [email]);
    await app.close();
    vi.unstubAllEnvs();
  });

  it('applies the configured refresh-cookie path, Secure and SameSite flags', async () => {
    const res = await request(app.getHttpServer()).post('/auth/register').send({ email, password: 'correct-horse-battery' }).expect(201);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
    expect(cookie).toMatch(/Path=\/api\/auth/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=None/);
    expect(cookie).toMatch(/HttpOnly/);
  });

  it('allows each configured origin, with credentials, and no others', async () => {
    const preflight = (origin: string) =>
      request(app.getHttpServer()).options('/auth/login').set('Origin', origin).set('Access-Control-Request-Method', 'POST');
    for (const ok of ['https://app.example.com', 'https://demo.example.com']) {
      const res = await preflight(ok).expect(204);
      expect(res.headers['access-control-allow-origin']).toBe(ok);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    }
    const denied = await preflight('https://evil.example.com');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sends security headers', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined(); // doesn't advertise the framework
  });
});
