import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

interface BudgetView {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  currency: string;
  amount: number;
  alertThreshold: number;
  month: string;
  spent: number;
  remaining: number;
  percent: number;
  status: 'ok' | 'warning' | 'over';
  projected: number | null;
  onPaceToExceed: boolean;
}

/*
 * November 2025 (a past month, so no pace projection), amounts in paise:
 *   Food & Dining : -50,000 and -30,000 = 80,000 spent
 *   Rent & Housing: -200,000
 *   Groceries     : -80,000
 *   uncategorised : -20,000          income +8,000,000 is never counted as spending
 * Budgets: Food 100,000 (80% alert) -> exactly 80% = warning
 *          Rent 150,000            -> 133% = over
 *          Groceries 80,000        -> exactly 100% = warning, not over
 *          Overall 1,000,000       -> 380,000 spent = 38% = ok
 */
describe('Budgets (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const emails: string[] = [];
  let tokenA: string;
  let tokenB: string;
  const ids: Record<string, string> = {};
  const budgetIds: Record<string, string> = {};

  const http = () => request(app.getHttpServer());
  const A = (r: request.Test) => r.set('Authorization', `Bearer ${tokenA}`);
  const B = (r: request.Test) => r.set('Authorization', `Bearer ${tokenB}`);
  const getA = (path: string) => A(http().get(path));
  const today = new Date().toLocaleDateString('en-CA');
  const thisMonth = today.slice(0, 7);

  async function signUp() {
    const email = `e2e-${randomUUID()}@example.com`;
    emails.push(email);
    const res = await http().post('/auth/register').send({ email, password: 'correct-horse-battery' }).expect(201);
    return res.body.accessToken as string;
  }
  const budgetsFor = async (month: string) => (await getA(`/budgets?month=${month}`).expect(200)).body as BudgetView[];
  const named = (list: BudgetView[], name: string | null) => list.find((b) => b.categoryName === name)!;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    tokenA = await signUp();
    tokenB = await signUp();

    const cats = (await getA('/categories')).body as { id: string; name: string }[];
    for (const c of cats) ids[c.name] = c.id;
    const account = (await A(http().post('/accounts').send({ name: 'Main', type: 'bank', currency: 'INR' }))).body.id;

    const tx = (date: string, amount: number, description: string, category?: string) =>
      A(http().post('/transactions').send({ accountId: account, date, amount, description, ...(category ? { categoryId: ids[category] } : {}) })).expect(201);
    await tx('2025-11-05', -50_000, 'Swiggy dinner', 'Food & Dining');
    await tx('2025-11-25', -30_000, 'Swiggy lunch', 'Food & Dining');
    await tx('2025-11-01', -200_000, 'Rent', 'Rent & Housing');
    await tx('2025-11-30', -80_000, 'Big shop', 'Groceries'); // last day of the month counts
    await tx('2025-11-10', -20_000, 'Misc');
    await tx('2025-11-20', 8_000_000, 'Salary', 'Salary');
    await tx('2025-12-01', -999_999, 'Next month food', 'Food & Dining'); // outside November
    await tx('2025-10-31', -999_999, 'Previous month food', 'Food & Dining'); // outside November

    const make = async (key: string, body: object) => {
      const res = await A(http().post('/budgets').send(body)).expect(201);
      budgetIds[key] = res.body.id;
    };
    await make('food', { categoryId: ids['Food & Dining'], amount: 100_000 });
    await make('rent', { categoryId: ids['Rent & Housing'], amount: 150_000 });
    await make('groceries', { categoryId: ids['Groceries'], amount: 80_000 });
    await make('overall', { amount: 1_000_000 });
  });

  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
    await app.close();
  });

  it('requires authentication', async () => {
    await http().get('/budgets').expect(401);
    await http().get('/budgets/alerts').expect(401);
    await http().post('/budgets').send({ amount: 1 }).expect(401);
  });

  describe('progress for a month', () => {
    it('reports spent, remaining, percent and status per budget', async () => {
      const list = await budgetsFor('2025-11');
      expect(named(list, 'Food & Dining')).toMatchObject({
        spent: 80_000, remaining: 20_000, percent: 80, status: 'warning', month: '2025-11', projected: null, onPaceToExceed: false,
      });
      expect(named(list, 'Rent & Housing')).toMatchObject({ spent: 200_000, remaining: -50_000, percent: 133, status: 'over' });
    });

    it('treats spending exactly at the limit as a warning, not over', async () => {
      expect(named(await budgetsFor('2025-11'), 'Groceries')).toMatchObject({ spent: 80_000, percent: 100, status: 'warning' });
    });

    it('the overall budget counts all expenses (categorised or not) and never income', async () => {
      const overall = named(await budgetsFor('2025-11'), null);
      expect(overall).toMatchObject({ categoryId: null, spent: 380_000, percent: 38, status: 'ok' });
    });

    it('only counts the requested month, including its first and last day', async () => {
      const list = await budgetsFor('2025-11');
      expect(named(list, 'Rent & Housing').spent).toBe(200_000); // 1 Nov
      expect(named(list, 'Groceries').spent).toBe(80_000); // 30 Nov
      expect(named(await budgetsFor('2025-12'), 'Food & Dining').spent).toBe(999_999);
      expect(named(await budgetsFor('2025-10'), 'Food & Dining').spent).toBe(999_999);
    });

    it('a month with no spending shows zero used', async () => {
      expect(named(await budgetsFor('2025-01'), 'Food & Dining')).toMatchObject({ spent: 0, percent: 0, status: 'ok', remaining: 100_000 });
    });

    it('lists the overall budget first', async () => {
      const list = await budgetsFor('2025-11');
      expect(list[0].categoryId).toBeNull();
    });

    it('defaults to the current month', async () => {
      expect((await getA('/budgets').expect(200)).body[0].month).toBe(thisMonth);
    });

    it('rejects a malformed month', async () => {
      await getA('/budgets?month=2025-13').expect(400);
      await getA('/budgets?month=Nov').expect(400);
    });
  });

  describe('creating and editing', () => {
    it('rejects duplicates for the same category or overall budget in one currency', async () => {
      await A(http().post('/budgets').send({ categoryId: ids['Food & Dining'], amount: 5 })).expect(409);
      await A(http().post('/budgets').send({ amount: 5 })).expect(409);
    });

    it('allows the same category in a different currency', async () => {
      const res = await A(http().post('/budgets').send({ categoryId: ids['Food & Dining'], currency: 'usd', amount: 5_000 })).expect(201);
      expect(res.body.currency).toBe('USD');
      await A(http().delete(`/budgets/${res.body.id}`)).expect(204);
    });

    it('validates input', async () => {
      const bad = (body: object) => A(http().post('/budgets').send({ categoryId: ids['Travel'], ...body })).expect(400);
      await bad({ amount: 0 });
      await bad({ amount: -5 });
      await bad({ amount: 10.5 });
      await bad({ amount: 100, alertThreshold: 0 });
      await bad({ amount: 100, alertThreshold: 101 });
      await bad({ amount: 100, currency: 'rupee' });
      await bad({ amount: 100, userId: randomUUID() }); // unknown field
      await A(http().post('/budgets').send({ categoryId: randomUUID(), amount: 100 })).expect(404);
    });

    it('updates the limit and alert level, and the status follows', async () => {
      const res = await A(http().patch(`/budgets/${budgetIds.food}`).send({ amount: 90_000, alertThreshold: 95 })).expect(200);
      expect(res.body).toMatchObject({ amount: 90_000, alertThreshold: 95 });
      // The month shown is the current one by default; check November explicitly.
      expect(named(await budgetsFor('2025-11'), 'Food & Dining')).toMatchObject({ percent: 89, status: 'ok' });
      await A(http().patch(`/budgets/${budgetIds.food}`).send({ amount: 100_000, alertThreshold: 80 })).expect(200);
    });

    it('cannot change what a budget covers', async () => {
      await A(http().patch(`/budgets/${budgetIds.food}`).send({ currency: 'USD' })).expect(400);
      await A(http().patch(`/budgets/${budgetIds.food}`).send({ categoryId: ids['Travel'] })).expect(400);
    });
  });

  describe('alerts for the current month', () => {
    it('is empty until spending reaches a threshold', async () => {
      expect((await getA('/budgets/alerts').expect(200)).body).toEqual([]);
    });

    it('lists only budgets at or past their threshold, computed live', async () => {
      const account = (await getA('/accounts')).body[0].id;
      const add = (amount: number, category: string) =>
        A(http().post('/transactions').send({ accountId: account, date: today, amount, description: 'today', categoryId: ids[category] })).expect(201);
      await add(-90_000, 'Food & Dining'); // 90% of 100,000: warning
      await add(-160_000, 'Rent & Housing'); // 160,000 of 150,000: over

      const alerts = (await getA('/budgets/alerts').expect(200)).body as BudgetView[];
      expect(alerts.map((a) => [a.categoryName, a.status]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual([
        ['Food & Dining', 'warning'],
        ['Rent & Housing', 'over'],
      ]);
      expect(alerts.every((a) => a.month === thisMonth)).toBe(true);
    });

    it('a pace projection is only given for the current month', async () => {
      const current = (await getA('/budgets').expect(200)).body as BudgetView[];
      const day = Number(today.slice(8, 10));
      for (const b of current) {
        if (day < 3) expect(b.projected).toBeNull();
        else expect(typeof b.projected).toBe('number');
      }
      expect(named(await budgetsFor('2025-11'), 'Food & Dining').projected).toBeNull();
    });
  });

  describe('deleting', () => {
    it('removes a budget', async () => {
      const res = await A(http().post('/budgets').send({ categoryId: ids['Travel'], amount: 1_000 })).expect(201);
      await A(http().delete(`/budgets/${res.body.id}`)).expect(204);
      await A(http().patch(`/budgets/${res.body.id}`).send({ amount: 5 })).expect(404);
    });

    it('deleting a category deletes its budgets, and the category list says how many were affected', async () => {
      const cat = (await A(http().post('/categories').send({ name: 'Temp', type: 'expense' })).expect(201)).body.id as string;
      await A(http().post('/budgets').send({ categoryId: cat, amount: 5_000 })).expect(201);
      const listed = ((await getA('/categories')).body as { id: string; budgetCount: number }[]).find((c) => c.id === cat)!;
      expect(listed.budgetCount).toBe(1);
      await A(http().delete(`/categories/${cat}`)).expect(204);
      const left = (await getA('/budgets').expect(200)).body as BudgetView[];
      expect(left.find((b) => b.categoryId === cat)).toBeUndefined();
    });
  });

  describe('isolation between users', () => {
    it("user B cannot see, change or delete user A's budgets (404)", async () => {
      expect((await B(http().get('/budgets')).expect(200)).body).toEqual([]);
      expect((await B(http().get('/budgets/alerts')).expect(200)).body).toEqual([]);
      await B(http().patch(`/budgets/${budgetIds.food}`).send({ amount: 1 })).expect(404);
      await B(http().delete(`/budgets/${budgetIds.food}`)).expect(404);
    });

    it("user B cannot budget against user A's category", async () => {
      await B(http().post('/budgets').send({ categoryId: ids['Food & Dining'], amount: 100 })).expect(404);
    });

    it("user A's spending never leaks into user B's budget progress", async () => {
      const bCats = (await B(http().get('/categories'))).body as { id: string; name: string }[];
      const bFood = bCats.find((c) => c.name === 'Food & Dining')!.id;
      await B(http().post('/budgets').send({ categoryId: bFood, amount: 100_000 })).expect(201);
      const list = (await B(http().get('/budgets?month=2025-11')).expect(200)).body as BudgetView[];
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ spent: 0, percent: 0, status: 'ok' });
    });
  });
});
