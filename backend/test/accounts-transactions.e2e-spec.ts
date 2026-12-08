import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

describe('Accounts and transactions (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const emails: string[] = [];
  let tokenA: string;
  let tokenB: string;

  const http = () => request(app.getHttpServer());
  const asA = (r: request.Test) => r.set('Authorization', `Bearer ${tokenA}`);
  const asB = (r: request.Test) => r.set('Authorization', `Bearer ${tokenB}`);

  async function signUp() {
    const email = `e2e-${randomUUID()}@example.com`;
    emails.push(email);
    const res = await http()
      .post('/auth/register')
      .send({ email, password: 'correct-horse-battery' })
      .expect(201);
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    tokenA = await signUp();
    tokenB = await signUp();
  });

  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
    await app.close();
  });

  it('requires authentication', async () => {
    await http().get('/accounts').expect(401);
    await http().get('/transactions').expect(401);
  });

  describe('accounts', () => {
    let accountId: string;

    it('creates an account with defaults and validates input', async () => {
      await asA(http().post('/accounts').send({ name: '', type: 'bank' })).expect(400);
      await asA(http().post('/accounts').send({ name: 'X', type: 'crypto' })).expect(400);
      await asA(
        http().post('/accounts').send({ name: 'X', type: 'bank', openingBalance: 10.5 }),
      ).expect(400);

      const res = await asA(
        http().post('/accounts').send({ name: '  HDFC Savings ', type: 'bank', openingBalance: 5_000_000 }),
      ).expect(201);
      accountId = res.body.id;
      expect(res.body).toMatchObject({
        name: 'HDFC Savings',
        currency: 'INR',
        openingBalance: 5_000_000,
        balance: 5_000_000,
        archivedAt: null,
      });
    });

    it('does not allow changing currency', async () => {
      await asA(http().patch(`/accounts/${accountId}`).send({ currency: 'USD' })).expect(400);
    });

    it('rejects a malformed id with 400', async () => {
      await asA(http().get('/accounts/not-a-uuid')).expect(400);
    });

    it('archives and unarchives, hiding archived accounts by default', async () => {
      await asA(http().post(`/accounts/${accountId}/archive`)).expect(200);
      const hidden = await asA(http().get('/accounts')).expect(200);
      expect(hidden.body.find((a: { id: string }) => a.id === accountId)).toBeUndefined();
      const all = await asA(http().get('/accounts?includeArchived=true')).expect(200);
      expect(all.body.find((a: { id: string }) => a.id === accountId)).toBeDefined();
      await asA(http().post(`/accounts/${accountId}/unarchive`)).expect(200);
    });
  });

  describe('transactions', () => {
    let accountId: string;
    let salaryId: string;

    beforeAll(async () => {
      const res = await asA(
        http().post('/accounts').send({ name: 'Main', type: 'bank', openingBalance: 100_000 }),
      );
      accountId = res.body.id;
    });

    const create = (body: object) => asA(http().post('/transactions').send(body));

    it('validates input', async () => {
      const ok = { accountId, date: '2026-12-01', amount: 100, description: 'x' };
      await create({ ...ok, amount: 12.5 }).expect(400); // floats are rejected
      await create({ ...ok, amount: 0 }).expect(400);
      await create({ ...ok, date: '2026-02-30' }).expect(400); // not a real date
      await create({ ...ok, date: '01/12/2026' }).expect(400);
      await create({ ...ok, description: '   ' }).expect(400);
      await create({ ...ok, userId: randomUUID() }).expect(400); // unknown field
    });

    it('creates transactions and the account balance reflects them', async () => {
      const salary = await create({
        accountId, date: '2026-12-01', amount: 8_000_000, description: 'Salary',
      }).expect(201);
      salaryId = salary.body.id;
      await create({ accountId, date: '2026-12-02', amount: -2_000_000, description: 'Rent' }).expect(201);
      await create({ accountId, date: '2026-12-03', amount: -120_050, description: 'Groceries_100%' }).expect(201);

      const acc = await asA(http().get(`/accounts/${accountId}`)).expect(200);
      expect(acc.body.balance).toBe(100_000 + 8_000_000 - 2_000_000 - 120_050);
    });

    it('lists newest first and paginates', async () => {
      const page1 = await asA(http().get(`/transactions?accountId=${accountId}&pageSize=2`)).expect(200);
      expect(page1.body.total).toBe(3);
      expect(page1.body.items.map((t: { description: string }) => t.description)).toEqual([
        'Groceries_100%',
        'Rent',
      ]);
      const page2 = await asA(http().get(`/transactions?accountId=${accountId}&pageSize=2&page=2`)).expect(200);
      expect(page2.body.items).toHaveLength(1);
      await asA(http().get('/transactions?pageSize=1000')).expect(400);
    });

    it('filters by date range and text, treating % and _ literally', async () => {
      const range = await asA(http().get('/transactions?from=2026-12-02&to=2026-12-02')).expect(200);
      expect(range.body.items.map((t: { description: string }) => t.description)).toEqual(['Rent']);

      const text = await asA(http().get('/transactions?q=salar')).expect(200);
      expect(text.body.total).toBe(1);

      const literal = await asA(http().get('/transactions?q=100%25')).expect(200);
      expect(literal.body.total).toBe(1);
      const wildcard = await asA(http().get('/transactions?q=%25')).expect(200);
      expect(wildcard.body.total).toBe(1); // only the one containing a real '%'
    });

    it('updates and deletes', async () => {
      const upd = await asA(http().patch(`/transactions/${salaryId}`).send({ amount: 9_000_000 })).expect(200);
      expect(upd.body.amount).toBe(9_000_000);
      await asA(http().delete(`/transactions/${salaryId}`)).expect(204);
      await asA(http().get(`/transactions/${salaryId}`)).expect(404);
    });

    it('refuses new transactions on an archived account', async () => {
      await asA(http().post(`/accounts/${accountId}/archive`)).expect(200);
      await create({ accountId, date: '2026-12-05', amount: 1, description: 'late' }).expect(400);
    });
  });

  describe('isolation between users', () => {
    let accountId: string;
    let txId: string;

    beforeAll(async () => {
      const acc = await asA(http().post('/accounts').send({ name: 'Private', type: 'cash' }));
      accountId = acc.body.id;
      const tx = await asA(
        http().post('/transactions').send({ accountId, date: '2026-12-01', amount: -500, description: 'secret' }),
      );
      txId = tx.body.id;
    });

    it('user B cannot see, change or delete user A data (404, not 403)', async () => {
      await asB(http().get(`/accounts/${accountId}`)).expect(404);
      await asB(http().patch(`/accounts/${accountId}`).send({ name: 'hacked' })).expect(404);
      await asB(http().post(`/accounts/${accountId}/archive`)).expect(404);
      await asB(http().get(`/transactions/${txId}`)).expect(404);
      await asB(http().patch(`/transactions/${txId}`).send({ amount: 1 })).expect(404);
      await asB(http().delete(`/transactions/${txId}`)).expect(404);
    });

    it("user B's lists never include user A's rows", async () => {
      const accs = await asB(http().get('/accounts?includeArchived=true')).expect(200);
      expect(accs.body).toEqual([]);
      const txs = await asB(http().get('/transactions')).expect(200);
      expect(txs.body.total).toBe(0);
    });

    it("user B cannot post a transaction into user A's account", async () => {
      await asB(
        http().post('/transactions').send({ accountId, date: '2026-12-01', amount: 1, description: 'x' }),
      ).expect(404);
    });

    it("user B cannot move their transaction into user A's account", async () => {
      const own = await asB(http().post('/accounts').send({ name: 'Mine', type: 'cash' }));
      const tx = await asB(
        http().post('/transactions').send({ accountId: own.body.id, date: '2026-12-01', amount: 1, description: 'mine' }),
      );
      await asB(http().patch(`/transactions/${tx.body.id}`).send({ accountId })).expect(404);
    });
  });
});
