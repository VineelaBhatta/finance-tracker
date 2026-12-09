import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

/*
 * Test data (amounts in paise/cents), INR account "Main" with opening balance 100,000:
 *   2026-10-15  +8,000,000  Salary
 *   2026-11-05  -  200,000  Rent            (Rent & Housing)
 *   2026-11-06  -   50,000  Swiggy dinner   (Food & Dining)
 *   2026-11-20  +8,000,000  Salary
 *   2026-12-02  -   70,000  Swiggy lunch    (Food & Dining)
 *   2026-12-03  -   50,000  swiggy LUNCH    (Food & Dining)
 *   2026-12-04  -   30,000  Misc            (no category)
 * USD account "Dollar" with opening balance 50,000:
 *   2026-12-05  -    2,500  Netflix
 */
describe('Dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const emails: string[] = [];
  let tokenA: string;
  let tokenB: string;

  const http = () => request(app.getHttpServer());
  const asA = (path: string) => http().get(path).set('Authorization', `Bearer ${tokenA}`);
  const asB = (path: string) => http().get(path).set('Authorization', `Bearer ${tokenB}`);

  async function signUp() {
    const email = `e2e-${randomUUID()}@example.com`;
    emails.push(email);
    const res = await http().post('/auth/register').send({ email, password: 'correct-horse-battery' }).expect(201);
    return res.body.accessToken as string;
  }
  const post = (path: string, body: object) => http().post(path).set('Authorization', `Bearer ${tokenA}`).send(body);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    tokenA = await signUp();
    tokenB = await signUp();

    const cats = (await http().get('/categories').set('Authorization', `Bearer ${tokenA}`)).body as { id: string; name: string }[];
    const id = (name: string) => cats.find((c) => c.name === name)!.id;

    const main = (await post('/accounts', { name: 'Main', type: 'bank', currency: 'INR', openingBalance: 100_000 })).body.id;
    const usd = (await post('/accounts', { name: 'Dollar', type: 'bank', currency: 'USD', openingBalance: 50_000 })).body.id;

    const tx = (accountId: string, date: string, amount: number, description: string, categoryName?: string) =>
      post('/transactions', { accountId, date, amount, description, ...(categoryName ? { categoryId: id(categoryName) } : {}) }).expect(201);
    await tx(main, '2026-10-15', 8_000_000, 'Salary', 'Salary');
    await tx(main, '2026-11-05', -200_000, 'Rent', 'Rent & Housing');
    await tx(main, '2026-11-06', -50_000, 'Swiggy dinner', 'Food & Dining');
    await tx(main, '2026-11-20', 8_000_000, 'Salary', 'Salary');
    await tx(main, '2026-12-02', -70_000, 'Swiggy lunch', 'Food & Dining');
    await tx(main, '2026-12-03', -50_000, 'swiggy LUNCH', 'Food & Dining');
    await tx(main, '2026-12-04', -30_000, 'Misc');
    await tx(usd, '2026-12-05', -2_500, 'Netflix');
  });

  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
    await app.close();
  });

  it('requires authentication', async () => {
    for (const path of ['summary', 'spending-by-category', 'monthly-trend', 'net-worth', 'top-spending', 'currencies']) {
      await http().get(`/dashboard/${path}?from=2026-01-01&to=2026-01-31`).expect(401);
    }
  });

  describe('summary', () => {
    it('totals a period and compares it with the equal-length period before', async () => {
      const res = await asA('/dashboard/summary?from=2026-11-01&to=2026-11-30&currency=INR').expect(200);
      expect(res.body).toMatchObject({
        currency: 'INR',
        income: 8_000_000,
        expense: 250_000,
        net: 7_750_000,
        transactionCount: 3,
        previous: { from: '2026-10-02', to: '2026-10-31', income: 8_000_000, expense: 0, net: 8_000_000, transactionCount: 1 },
      });
    });

    it('includes both boundary days of the range', async () => {
      const res = await asA('/dashboard/summary?from=2026-12-02&to=2026-12-04').expect(200);
      expect(res.body).toMatchObject({ expense: 150_000, transactionCount: 3 });
      const narrow = await asA('/dashboard/summary?from=2026-12-03&to=2026-12-03').expect(200);
      expect(narrow.body).toMatchObject({ expense: 50_000, transactionCount: 1 });
    });

    it('never mixes currencies', async () => {
      const usd = await asA('/dashboard/summary?from=2026-12-01&to=2026-12-31&currency=USD').expect(200);
      expect(usd.body).toMatchObject({ currency: 'USD', expense: 2_500, income: 0 });
      const inr = await asA('/dashboard/summary?from=2026-12-01&to=2026-12-31&currency=INR').expect(200);
      expect(inr.body.expense).toBe(150_000);
    });

    it('defaults to the currency of the oldest account, and lists currencies', async () => {
      const res = await asA('/dashboard/summary?from=2026-12-01&to=2026-12-31').expect(200);
      expect(res.body.currency).toBe('INR');
      expect((await asA('/dashboard/currencies').expect(200)).body).toEqual(['INR', 'USD']);
    });

    it('returns zeros for an empty period', async () => {
      const res = await asA('/dashboard/summary?from=2020-01-01&to=2020-01-31').expect(200);
      expect(res.body).toMatchObject({ income: 0, expense: 0, net: 0, transactionCount: 0 });
    });
  });

  describe('spending by category', () => {
    it('groups expenses, largest first, with an Uncategorised bucket', async () => {
      const res = await asA('/dashboard/spending-by-category?from=2026-12-01&to=2026-12-31&currency=INR').expect(200);
      expect(res.body.totalExpense).toBe(150_000);
      expect(res.body.items.map((i: { name: string; total: number; count: number }) => [i.name, i.total, i.count])).toEqual([
        ['Food & Dining', 120_000, 2],
        ['Uncategorised', 30_000, 1],
      ]);
      expect(res.body.items[1].categoryId).toBeNull();
    });

    it('ignores income', async () => {
      const res = await asA('/dashboard/spending-by-category?from=2026-10-01&to=2026-10-31').expect(200);
      expect(res.body).toMatchObject({ totalExpense: 0, items: [] });
    });

    it('covers a multi-month range', async () => {
      const res = await asA('/dashboard/spending-by-category?from=2026-11-01&to=2026-12-31&currency=INR').expect(200);
      const byName = Object.fromEntries(res.body.items.map((i: { name: string; total: number }) => [i.name, i.total]));
      expect(byName).toEqual({ 'Food & Dining': 170_000, 'Rent & Housing': 200_000, Uncategorised: 30_000 });
      expect(res.body.items[0].name).toBe('Rent & Housing');
    });
  });

  describe('monthly trend and net worth', () => {
    it('returns income and expense per month, oldest first', async () => {
      const res = await asA('/dashboard/monthly-trend?months=3&until=2026-12-15&currency=INR').expect(200);
      expect(res.body.months).toEqual([
        { month: '2026-10', income: 8_000_000, expense: 0, net: 8_000_000 },
        { month: '2026-11', income: 8_000_000, expense: 250_000, net: 7_750_000 },
        { month: '2026-12', income: 0, expense: 150_000, net: -150_000 },
      ]);
    });

    it('fills months without activity with zeros', async () => {
      const res = await asA('/dashboard/monthly-trend?months=5&until=2026-12-31&currency=INR').expect(200);
      expect(res.body.months.map((m: { month: string }) => m.month)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
      expect(res.body.months[0]).toEqual({ month: '2026-08', income: 0, expense: 0, net: 0 });
    });

    it('net worth is opening balances plus transactions up to each month end', async () => {
      const res = await asA('/dashboard/net-worth?months=3&until=2026-12-31&currency=INR').expect(200);
      expect(res.body.months).toEqual([
        { month: '2026-10', netWorth: 8_100_000 },
        { month: '2026-11', netWorth: 15_850_000 },
        { month: '2026-12', netWorth: 15_700_000 },
      ]);
    });

    it('counts transactions from before the window in the starting balance', async () => {
      const res = await asA('/dashboard/net-worth?months=1&until=2026-12-31&currency=INR').expect(200);
      expect(res.body.months).toEqual([{ month: '2026-12', netWorth: 15_700_000 }]);
    });

    it('net worth for another currency uses only that currency’s accounts', async () => {
      const res = await asA('/dashboard/net-worth?months=1&until=2026-12-31&currency=USD').expect(200);
      expect(res.body.months).toEqual([{ month: '2026-12', netWorth: 47_500 }]);
    });
  });

  describe('top spending', () => {
    it('groups by description ignoring case, biggest first', async () => {
      const res = await asA('/dashboard/top-spending?from=2026-12-01&to=2026-12-31&currency=INR').expect(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items[0]).toMatchObject({ total: 120_000, count: 2 });
      expect(res.body.items[0].name.toLowerCase()).toBe('swiggy lunch');
      expect(res.body.items[1]).toMatchObject({ name: 'Misc', total: 30_000, count: 1 });
    });

    it('respects the limit', async () => {
      const res = await asA('/dashboard/top-spending?from=2026-11-01&to=2026-12-31&currency=INR&limit=1').expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].total).toBe(200_000); // Rent
    });
  });

  describe('validation', () => {
    it('rejects bad periods, currencies and sizes', async () => {
      await asA('/dashboard/summary?from=2026-12-31&to=2026-12-01').expect(400);
      await asA('/dashboard/summary?from=2026-12-01').expect(400);
      await asA('/dashboard/summary?from=2026-02-30&to=2026-03-01').expect(400);
      await asA('/dashboard/summary?from=2026-12-01&to=2026-12-31&currency=rupee').expect(400);
      await asA('/dashboard/summary?from=2000-01-01&to=2026-12-31').expect(400); // longer than 10 years
      await asA('/dashboard/monthly-trend?months=25').expect(400);
      await asA('/dashboard/monthly-trend?months=0').expect(400);
      await asA('/dashboard/top-spending?from=2026-12-01&to=2026-12-31&limit=0').expect(400);
    });

    it('accepts a lower-case currency', async () => {
      await asA('/dashboard/summary?from=2026-12-01&to=2026-12-31&currency=inr').expect(200);
    });
  });

  describe('isolation between users', () => {
    it("user B sees none of user A's numbers", async () => {
      const summary = await asB('/dashboard/summary?from=2026-01-01&to=2026-12-31').expect(200);
      expect(summary.body).toMatchObject({ income: 0, expense: 0, transactionCount: 0 });
      const spend = await asB('/dashboard/spending-by-category?from=2026-01-01&to=2026-12-31').expect(200);
      expect(spend.body.items).toEqual([]);
      const worth = await asB('/dashboard/net-worth?months=3&until=2026-12-31&currency=INR').expect(200);
      expect(worth.body.months.every((m: { netWorth: number }) => m.netWorth === 0)).toBe(true);
      const top = await asB('/dashboard/top-spending?from=2026-01-01&to=2026-12-31').expect(200);
      expect(top.body.items).toEqual([]);
      expect((await asB('/dashboard/currencies').expect(200)).body).toEqual([]);
    });
  });
});
