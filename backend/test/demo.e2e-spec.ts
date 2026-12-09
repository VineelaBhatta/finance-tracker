import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

describe('Demo data (e2e), demo sign-in disabled', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const emails: string[] = [];
  const http = () => request(app.getHttpServer());

  async function signUp() {
    const email = `e2e-${randomUUID()}@example.com`;
    emails.push(email);
    const res = await http().post('/auth/register').send({ email, password: 'correct-horse-battery' }).expect(201);
    return res.body.accessToken as string;
  }
  const as = (token: string, method: 'get' | 'post', path: string) => http()[method](path).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
  });
  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
    await app.close();
  });

  it('reports demo sign-in as disabled and refuses it, without needing a login', async () => {
    expect((await http().get('/demo/status').expect(200)).body).toEqual({ enabled: false });
    await http().post('/auth/demo').expect(404);
  });

  it('loading sample data requires authentication', async () => {
    await http().post('/demo/load').expect(401);
  });

  it('fills an empty account with accounts, rule-categorised transactions, rules and budgets', async () => {
    const token = await signUp();
    const res = await as(token, 'post', '/demo/load').expect(201);
    expect(res.body).toMatchObject({ accounts: 2, rules: 16, budgets: 5 });
    expect(res.body.transactions).toBeGreaterThan(60);

    const accounts = (await as(token, 'get', '/accounts').expect(200)).body as { name: string; balance: number }[];
    expect(accounts.map((a) => a.name).sort()).toEqual(['Cash Wallet', 'HDFC Savings']);

    const txs = (await as(token, 'get', '/transactions?pageSize=100').expect(200)).body;
    expect(txs.total).toBe(res.body.transactions);
    const categorised = (txs.items as { categorySource: string | null }[]).filter((t) => t.categorySource === 'rule');
    expect(categorised.length / txs.items.length).toBeGreaterThan(0.8); // rules did the work
  });

  it('feeds every part of the app: dashboard, budgets and rules', async () => {
    const token = await signUp();
    await as(token, 'post', '/demo/load').expect(201);

    const from = new Date(Date.now() - 100 * 86_400_000).toLocaleDateString('en-CA');
    const to = new Date().toLocaleDateString('en-CA');
    const summary = (await as(token, 'get', `/dashboard/summary?from=${from}&to=${to}`).expect(200)).body;
    expect(summary.income).toBeGreaterThan(0);
    expect(summary.expense).toBeGreaterThan(0);

    const trend = (await as(token, 'get', '/dashboard/monthly-trend?months=4').expect(200)).body.months as { income: number }[];
    expect(trend.filter((m) => m.income > 0).length).toBeGreaterThanOrEqual(3);

    const budgets = (await as(token, 'get', '/budgets').expect(200)).body as { categoryId: string | null }[];
    expect(budgets).toHaveLength(5);
    expect(budgets.filter((b) => b.categoryId === null)).toHaveLength(1);
    expect((await as(token, 'get', '/rules').expect(200)).body).toHaveLength(16);
  });

  it('refuses to load twice, and refuses a user who already has an account', async () => {
    const token = await signUp();
    await as(token, 'post', '/demo/load').expect(201);
    await as(token, 'post', '/demo/load').expect(409);

    const other = await signUp();
    await http().post('/accounts').set('Authorization', `Bearer ${other}`).send({ name: 'Mine', type: 'bank' }).expect(201);
    await as(other, 'post', '/demo/load').expect(409); // real data is never mixed with sample data
    expect((await as(other, 'get', '/transactions').expect(200)).body.total).toBe(0);
  });

  it("loading sample data for one user never touches another user's data", async () => {
    const a = await signUp();
    const b = await signUp();
    await as(a, 'post', '/demo/load').expect(201);
    expect((await as(b, 'get', '/accounts?includeArchived=true').expect(200)).body).toEqual([]);
    expect((await as(b, 'get', '/transactions').expect(200)).body.total).toBe(0);
  });

  it('recreates a default category the user had deleted, instead of failing', async () => {
    const token = await signUp();
    const cats = (await as(token, 'get', '/categories').expect(200)).body as { id: string; name: string }[];
    const food = cats.find((c) => c.name === 'Food & Dining')!;
    await http().delete(`/categories/${food.id}`).set('Authorization', `Bearer ${token}`).expect(204);
    await as(token, 'post', '/demo/load').expect(201);
    const after = (await as(token, 'get', '/categories').expect(200)).body as { name: string }[];
    expect(after.some((c) => c.name === 'Food & Dining')).toBe(true);
  });
});
