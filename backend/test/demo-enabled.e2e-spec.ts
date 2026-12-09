import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { vi } from 'vitest';
import { CLEANUP_DEMO_USERS } from './../src/config/queues.js';
import { MaintenanceProcessor } from './../src/processors/maintenance.processor.js';

describe('Demo sign-in enabled (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const http = () => request(app.getHttpServer());
  // Delete ONLY the users this file created: other test files run in parallel against the same database.
  const created: string[] = [];
  const track = <T extends { user: { id: string } }>(body: T) => {
    created.push(body.user.id);
    return body;
  };

  beforeAll(async () => {
    vi.stubEnv('DEMO_ENABLED', 'true');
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
    await ds.query('DELETE FROM users WHERE id = ANY($1)', [created]);
    await app.close();
    vi.unstubAllEnvs();
  });

  it('reports itself as enabled', async () => {
    expect((await http().get('/demo/status').expect(200)).body).toEqual({ enabled: true });
  });

  it('signs a visitor into a fresh throwaway account that already has data', async () => {
    const res = await http().post('/auth/demo').expect(201);
    track(res.body);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.email).toMatch(/^demo-.+@demo\.invalid$/);
    expect(JSON.stringify(res.body)).not.toMatch(/hash|password/i);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
    expect(cookie).toMatch(/HttpOnly/);

    const token = res.body.accessToken as string;
    const accounts = (await http().get('/accounts').set('Authorization', `Bearer ${token}`).expect(200)).body;
    expect(accounts).toHaveLength(2);
    const [row] = await ds.query('SELECT is_demo FROM users WHERE id = $1', [res.body.user.id]);
    expect(row.is_demo).toBe(true);
  });

  it('gives every visitor their own separate data', async () => {
    const a = track((await http().post('/auth/demo').expect(201)).body);
    const b = track((await http().post('/auth/demo').expect(201)).body);
    expect(a.user.id).not.toBe(b.user.id);
    const accountsOfA = (await http().get('/accounts').set('Authorization', `Bearer ${a.accessToken}`).expect(200)).body as { id: string }[];
    const accountsOfB = (await http().get('/accounts').set('Authorization', `Bearer ${b.accessToken}`).expect(200)).body as { id: string }[];
    expect(accountsOfA.map((x) => x.id).filter((id) => accountsOfB.some((y) => y.id === id))).toEqual([]);
  });

  it('the cleanup job deletes only demo users older than a day, with all of their data', async () => {
    const old = track((await http().post('/auth/demo').expect(201)).body);
    const fresh = track((await http().post('/auth/demo').expect(201)).body);
    const real = track((await http().post('/auth/register').send({ email: `e2e-${Date.now()}@example.com`, password: 'correct-horse-battery' }).expect(201)).body);
    await ds.query("UPDATE users SET created_at = now() - interval '25 hours' WHERE id = ANY($1)", [[old.user.id, real.user.id]]);

    await app.get(MaintenanceProcessor).process({ name: CLEANUP_DEMO_USERS } as never);

    const left = (await ds.query('SELECT id FROM users WHERE id = ANY($1)', [[old.user.id, fresh.user.id, real.user.id]])) as { id: string }[];
    expect(left.map((u) => u.id).sort((a, b) => a.localeCompare(b))).toEqual([fresh.user.id, real.user.id].sort((a, b) => a.localeCompare(b))); // old demo user gone; old REAL user kept
    const [orphans] = await ds.query('SELECT count(*)::int AS n FROM accounts WHERE user_id = $1', [old.user.id]);
    expect(orphans.n).toBe(0); // its accounts went with it
  });
});
