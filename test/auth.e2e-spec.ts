import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

const PASSWORD = 'correct-horse-battery';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const email = `e2e-${randomUUID()}@example.com`;

  const refreshCookie = (res: request.Response) =>
    (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) =>
      c.startsWith('refresh_token='),
    );

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
  });

  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = $1', [email]);
    await app.close();
  });

  it('rejects protected routes without a token', () =>
    request(app.getHttpServer()).get('/me').expect(401));

  it('validates the register body', () =>
    request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'not-an-email', password: 'short' })
      .expect(400));

  it('registers, sets an httpOnly refresh cookie, and never returns the hash', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: email.toUpperCase(), password: PASSWORD })
      .expect(201);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.email).toBe(email);
    expect(JSON.stringify(res.body)).not.toMatch(/hash/i);
    const cookie = refreshCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Path=\/auth/);
  });

  it('rejects a duplicate email (case-insensitive)', () =>
    request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password: PASSWORD })
      .expect(409));

  it('rejects a wrong password and an unknown email identically', async () => {
    const wrong = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'wrong-password' })
      .expect(401);
    const unknown = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: `nobody-${randomUUID()}@example.com`, password: PASSWORD })
      .expect(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('logs in, serves /me, rotates the refresh token, and detects reuse', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);

    const me = await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body.email).toBe(email);

    const first = refreshCookie(login)!.split(';')[0];
    const rotated = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', first)
      .expect(200);
    const second = refreshCookie(rotated)!.split(';')[0];
    expect(second).not.toBe(first);

    // Replaying the old token fails and revokes the whole chain, including the new token.
    await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', first).expect(401);
    await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', second).expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const cookie = refreshCookie(login)!.split(';')[0];
    await request(app.getHttpServer()).post('/auth/logout').set('Cookie', cookie).expect(204);
    await request(app.getHttpServer()).post('/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('refresh without a cookie is 401', () =>
    request(app.getHttpServer()).post('/auth/refresh').expect(401));
});
