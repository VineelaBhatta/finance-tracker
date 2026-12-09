import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toLocaleDateString('en-CA');

describe('CSV export and recurring payments (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const emails: string[] = [];
  let tokenA: string;
  let tokenB: string;
  let accountId: string;

  const http = () => request(app.getHttpServer());
  const A = (path: string) => http().get(path).set('Authorization', `Bearer ${tokenA}`);
  const B = (path: string) => http().get(path).set('Authorization', `Bearer ${tokenB}`);

  async function signUp() {
    const email = `e2e-${randomUUID()}@example.com`;
    emails.push(email);
    return (await http().post('/auth/register').send({ email, password: 'correct-horse-battery' }).expect(201)).body.accessToken as string;
  }
  const addTx = (body: object) => http().post('/transactions').set('Authorization', `Bearer ${tokenA}`).send({ accountId, ...body }).expect(201);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    tokenA = await signUp();
    tokenB = await signUp();
    accountId = (await http().post('/accounts').set('Authorization', `Bearer ${tokenA}`).send({ name: 'Main', type: 'bank' })).body.id;
  });
  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
    await app.close();
  });

  describe('transactions export', () => {
    beforeAll(async () => {
      const food = ((await A('/categories')).body as { id: string; name: string }[]).find((c) => c.name === 'Food & Dining')!.id;
      await addTx({ date: '2026-11-05', amount: -120_050, description: 'Groceries', categoryId: food });
      await addTx({ date: '2026-11-06', amount: 5_000_000, description: 'Salary, November' }); // comma
      await addTx({ date: '2026-11-07', amount: -1_999, description: '=HYPERLINK("http://evil.example","click")' }); // formula injection
      await addTx({ date: '2026-12-01', amount: -500, description: 'Say "hello"', notes: 'line one' }); // quotes
    });

    it('requires authentication', async () => {
      await http().get('/transactions/export').expect(401);
    });

    it('returns a downloadable CSV with a BOM, a header and exact amounts', async () => {
      const res = await A('/transactions/export').expect(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.headers['content-disposition']).toMatch(/attachment; filename="transactions-\d{4}-\d{2}-\d{2}\.csv"/);
      const text = res.text;
      expect(text.charCodeAt(0)).toBe(0xfeff);
      const lines = text.slice(1).trim().split('\r\n');
      expect(lines[0]).toBe('Date,Account,Description,Category,Amount,Currency,Notes');
      expect(lines).toContain('2026-11-05,Main,Groceries,Food & Dining,-1200.50,INR,');
      expect(lines).toContain('2026-11-06,Main,"Salary, November",,50000.00,INR,');
      expect(lines).toHaveLength(5); // header + 4 rows
    });

    it('quotes embedded quotes, and neutralises text a spreadsheet would run as a formula', async () => {
      const text = (await A('/transactions/export').expect(200)).text;
      expect(text).toContain('"Say ""hello"""');
      expect(text).toContain("\"'=HYPERLINK(\"\"http://evil.example\"\",\"\"click\"\")\""); // leading quote, quoted and escaped
      expect(text).not.toMatch(/(^|,)=HYPERLINK/m);
    });

    it('applies the same filters as the list, ignoring pagination', async () => {
      const filtered = (await A('/transactions/export?from=2026-11-06&to=2026-11-30&q=salary').expect(200)).text.slice(1).trim().split('\r\n');
      expect(filtered).toHaveLength(2);
      expect(filtered[1]).toContain('Salary');
      const all = (await A('/transactions/export?pageSize=1').expect(200)).text.slice(1).trim().split('\r\n');
      expect(all).toHaveLength(5); // pageSize doesn't truncate an export
    });

    it('exports only the signed-in user’s data', async () => {
      const text = (await B('/transactions/export').expect(200)).text.slice(1).trim();
      expect(text).toBe('Date,Account,Description,Category,Amount,Currency,Notes');
    });

    it('is not shadowed by the :id route', async () => {
      await A('/transactions/export').expect(200); // would be 400 if "export" were parsed as a UUID
    });
  });

  describe('recurring payments', () => {
    beforeAll(async () => {
      // Monthly, steady: a subscription and rent; the last payment was 10 days ago, so each is still active.
      for (const n of [70, 40, 10]) await addTx({ date: daysAgo(n), amount: -64_900, description: `NETFLIX.COM ${n}` });
      for (const n of [72, 42, 12]) await addTx({ date: daysAgo(n), amount: -2_200_000, description: 'NEFT RENT - PRIYA REALTY' });
      // Regular dates but the amount swings wildly (a bill), and a steady amount on random dates (a habit).
      for (const [n, amount] of [[75, 90_000], [45, 210_000], [15, 130_000]]) await addTx({ date: daysAgo(n), amount: -amount, description: 'ELECTRICITY BILL' });
      for (const n of [3, 9, 31, 33]) await addTx({ date: daysAgo(n), amount: -15_000, description: 'COFFEE SHOP' });
      // Income is never reported as a recurring payment.
      for (const n of [68, 38, 8]) await addTx({ date: daysAgo(n), amount: 8_500_000, description: 'NEFT SALARY ACME' });
    });

    it('requires authentication', async () => {
      await http().get('/dashboard/recurring').expect(401);
    });

    it('finds steady subscriptions and rent, biggest monthly cost first, with a total', async () => {
      const res = (await A('/dashboard/recurring').expect(200)).body;
      expect(res.currency).toBe('INR');
      expect(res.items.map((i: { name: string }) => i.name.replace(/ \d+$/, ''))).toEqual(['NEFT RENT - PRIYA REALTY', 'NETFLIX.COM']);
      const rent = res.items[0];
      expect(rent).toMatchObject({ frequency: 'monthly', occurrences: 3, averageAmount: 2_200_000, monthlyCost: 2_200_000, lastDate: daysAgo(12) });
      expect(res.monthlyTotal).toBe(2_200_000 + 64_900);
    });

    it('predicts the next monthly payment on the same day of the next month', async () => {
      const [rent] = (await A('/dashboard/recurring').expect(200)).body.items;
      const last = new Date(`${rent.lastDate}T00:00:00Z`);
      const next = new Date(`${rent.nextExpected}T00:00:00Z`);
      const gapDays = (next.getTime() - last.getTime()) / 86_400_000;
      expect(gapDays).toBeGreaterThanOrEqual(28); // one calendar month is 28 to 31 days
      expect(gapDays).toBeLessThanOrEqual(31);
      expect(next.getUTCDate() === last.getUTCDate() || next.getUTCDate() <= 28).toBe(true); // same day, or clamped
    });

    it('ignores variable bills, irregular habits and income', async () => {
      const names = ((await A('/dashboard/recurring').expect(200)).body.items as { name: string }[]).map((i) => i.name);
      expect(names.some((n) => /ELECTRICITY|COFFEE|SALARY/.test(n))).toBe(false);
    });

    it('is per user and per currency', async () => {
      expect((await B('/dashboard/recurring').expect(200)).body.items).toEqual([]);
      expect((await A('/dashboard/recurring?currency=USD').expect(200)).body.items).toEqual([]);
      await A('/dashboard/recurring?currency=rupee').expect(400);
    });
  });
});
