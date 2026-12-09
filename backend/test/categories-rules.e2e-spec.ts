import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

interface Category { id: string; name: string; type: string; transactionCount: number; ruleCount: number }

describe('Categories and rules (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const emails: string[] = [];
  let tokenA: string;
  let tokenB: string;
  let accountId: string;
  let food: Category;
  let shopping: Category;

  const http = () => request(app.getHttpServer());
  const asA = (r: request.Test) => r.set('Authorization', `Bearer ${tokenA}`);
  const asB = (r: request.Test) => r.set('Authorization', `Bearer ${tokenB}`);

  async function signUp() {
    const email = `e2e-${randomUUID()}@example.com`;
    emails.push(email);
    const res = await http().post('/auth/register').send({ email, password: 'correct-horse-battery' }).expect(201);
    return res.body.accessToken as string;
  }
  const categories = async (as: typeof asA = asA) => (await as(http().get('/categories')).expect(200)).body as Category[];
  const addTx = (description: string, extra: object = {}) =>
    asA(http().post('/transactions').send({ accountId, date: '2026-12-01', amount: -100, description, ...extra }));
  const getTx = async (id: string) => (await asA(http().get(`/transactions/${id}`)).expect(200)).body;
  const addRule = (body: object) => asA(http().post('/rules').send(body));

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    tokenA = await signUp();
    tokenB = await signUp();
    accountId = (await asA(http().post('/accounts').send({ name: 'Main', type: 'bank' }))).body.id;
    const all = await categories();
    food = all.find((c) => c.name === 'Food & Dining')!;
    shopping = all.find((c) => c.name === 'Shopping')!;
  });

  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
    await app.close();
  });

  it('requires authentication', async () => {
    await http().get('/categories').expect(401);
    await http().get('/rules').expect(401);
    await http().post('/transactions/apply-rules').expect(401);
  });

  describe('categories', () => {
    it('seeds the default categories on registration', async () => {
      const all = await categories();
      expect(all).toHaveLength(13);
      expect(all.filter((c) => c.type === 'income').map((c) => c.name)).toEqual(
        expect.arrayContaining(['Salary', 'Interest', 'Other income']),
      );
    });

    it('creates, renames and rejects duplicates case-insensitively', async () => {
      const made = await asA(http().post('/categories').send({ name: ' Pets ', type: 'expense', color: '#123abc' })).expect(201);
      expect(made.body).toMatchObject({ name: 'Pets', color: '#123abc', transactionCount: 0, ruleCount: 0 });
      await asA(http().post('/categories').send({ name: 'pets', type: 'expense' })).expect(409);
      await asA(http().patch(`/categories/${made.body.id}`).send({ name: 'Pet care' })).expect(200);
      await asA(http().patch(`/categories/${made.body.id}`).send({ name: 'FOOD & dining' })).expect(409);
    });

    it('validates input', async () => {
      await asA(http().post('/categories').send({ name: 'X', type: 'nope' })).expect(400);
      await asA(http().post('/categories').send({ name: 'X', type: 'expense', color: 'red' })).expect(400);
      await asA(http().post('/categories').send({ name: '   ', type: 'expense' })).expect(400);
    });
  });

  describe('rules and auto-categorisation', () => {
    let swiggyRuleId: string;

    it('validates rules and requires an owned category', async () => {
      await addRule({ categoryId: food.id, matchType: 'regex', pattern: 'x' }).expect(400);
      await addRule({ categoryId: food.id, matchType: 'contains', pattern: '  ' }).expect(400);
      await addRule({ categoryId: food.id, matchType: 'contains', pattern: 'x', priority: 0 }).expect(400);
      await addRule({ categoryId: randomUUID(), matchType: 'contains', pattern: 'x' }).expect(404);
    });

    it('auto-categorises new transactions using the matching rule', async () => {
      const rule = await addRule({ categoryId: food.id, matchType: 'contains', pattern: 'swiggy' }).expect(201);
      swiggyRuleId = rule.body.id;
      const tx = await addTx('UPI-SWIGGY order 42').expect(201);
      expect(tx.body).toMatchObject({ categoryId: food.id, categorySource: 'rule' });
      const none = await addTx('Mystery payment').expect(201);
      expect(none.body).toMatchObject({ categoryId: null, categorySource: null });
    });

    it('the lowest priority number wins', async () => {
      await addRule({ categoryId: shopping.id, matchType: 'contains', pattern: 'amazon', priority: 200 }).expect(201);
      await addRule({ categoryId: food.id, matchType: 'contains', pattern: 'amazon fresh', priority: 10 }).expect(201);
      const fresh = await addTx('AMAZON FRESH groceries').expect(201);
      expect(fresh.body.categoryId).toBe(food.id);
      const plain = await addTx('Amazon order').expect(201);
      expect(plain.body.categoryId).toBe(shopping.id);
    });

    it('a manually chosen category is never overwritten', async () => {
      const tx = await addTx('Swiggy gift card', { categoryId: shopping.id }).expect(201);
      expect(tx.body).toMatchObject({ categoryId: shopping.id, categorySource: 'manual' });
      await asA(http().post('/transactions/apply-rules')).expect(200);
      expect((await getTx(tx.body.id)).categoryId).toBe(shopping.id);
      // Editing the description of a manual transaction keeps the manual category.
      await asA(http().patch(`/transactions/${tx.body.id}`).send({ description: 'Zomato gift' })).expect(200);
      expect((await getTx(tx.body.id)).categoryId).toBe(shopping.id);
      // Sending null hands control back to the rules.
      const back = await asA(http().patch(`/transactions/${tx.body.id}`).send({ categoryId: null })).expect(200);
      expect(back.body).toMatchObject({ categoryId: null, categorySource: null });
    });

    it('re-categorises rule-assigned transactions when the description changes', async () => {
      const tx = await addTx('Swiggy dinner').expect(201);
      expect(tx.body.categoryId).toBe(food.id);
      const edited = await asA(http().patch(`/transactions/${tx.body.id}`).send({ description: 'Amazon order' })).expect(200);
      expect(edited.body).toMatchObject({ categoryId: shopping.id, categorySource: 'rule' });
    });

    it('apply-rules categorises existing transactions when a new rule is added, and un-assigns when a rule is removed', async () => {
      const old = await addTx('Uber ride to office').expect(201);
      expect(old.body.categoryId).toBeNull();
      const transport = (await categories()).find((c) => c.name === 'Transport')!;
      const rule = await addRule({ categoryId: transport.id, matchType: 'starts_with', pattern: 'uber' }).expect(201);
      const applied = await asA(http().post('/transactions/apply-rules')).expect(200);
      expect(applied.body.updated).toBeGreaterThanOrEqual(1);
      expect((await getTx(old.body.id)).categoryId).toBe(transport.id);

      await asA(http().delete(`/rules/${rule.body.id}`)).expect(204);
      await asA(http().post('/transactions/apply-rules')).expect(200);
      expect((await getTx(old.body.id)).categoryId).toBeNull();
    });

    it('updates a rule', async () => {
      const upd = await asA(http().patch(`/rules/${swiggyRuleId}`).send({ pattern: 'zomato', priority: 5 })).expect(200);
      expect(upd.body).toMatchObject({ pattern: 'zomato', priority: 5 });
      const list = await asA(http().get('/rules')).expect(200);
      expect(list.body[0].id).toBe(swiggyRuleId); // priority 5 is checked first
    });
  });

  describe('bulk categorise and filters', () => {
    let ids: string[];

    beforeAll(async () => {
      ids = [];
      for (const d of ['bulk one', 'bulk two', 'bulk three']) ids.push((await addTx(d)).body.id);
    });

    it('sets a category on many transactions, and clears it with null', async () => {
      const set = await asA(http().post('/transactions/bulk-categorize').send({ transactionIds: ids, categoryId: shopping.id })).expect(200);
      expect(set.body.updated).toBe(3);
      expect(await getTx(ids[0])).toMatchObject({ categoryId: shopping.id, categorySource: 'manual' });
      const cleared = await asA(http().post('/transactions/bulk-categorize').send({ transactionIds: [ids[0]], categoryId: null })).expect(200);
      expect(cleared.body.updated).toBe(1);
      expect(await getTx(ids[0])).toMatchObject({ categoryId: null, categorySource: null });
    });

    it('validates the bulk request', async () => {
      await asA(http().post('/transactions/bulk-categorize').send({ transactionIds: [], categoryId: shopping.id })).expect(400);
      await asA(http().post('/transactions/bulk-categorize').send({ transactionIds: ['nope'] })).expect(400);
      await asA(http().post('/transactions/bulk-categorize').send({ transactionIds: ids, categoryId: randomUUID() })).expect(404);
    });

    it('filters by category and by uncategorised', async () => {
      const byCat = await asA(http().get(`/transactions?categoryId=${shopping.id}&q=bulk`)).expect(200);
      expect(byCat.body.total).toBe(2);
      const none = await asA(http().get('/transactions?uncategorized=true&q=bulk')).expect(200);
      expect(none.body.total).toBe(1);
      expect(none.body.items[0].id).toBe(ids[0]);
    });
  });

  describe('deleting a category', () => {
    it('removes its rules and leaves its transactions uncategorised', async () => {
      const cat = (await asA(http().post('/categories').send({ name: 'Temporary', type: 'expense' })).expect(201)).body as Category;
      await addRule({ categoryId: cat.id, matchType: 'contains', pattern: 'tempvendor' }).expect(201);
      const tx = await addTx('tempvendor payment').expect(201);
      expect(tx.body.categoryId).toBe(cat.id);

      const listed = (await categories()).find((c) => c.id === cat.id)!;
      expect(listed).toMatchObject({ transactionCount: 1, ruleCount: 1 });

      await asA(http().delete(`/categories/${cat.id}`)).expect(204);
      expect(await getTx(tx.body.id)).toMatchObject({ categoryId: null, categorySource: null });
      const rules = (await asA(http().get('/rules')).expect(200)).body as { categoryId: string }[];
      expect(rules.find((r) => r.categoryId === cat.id)).toBeUndefined();
    });
  });

  describe('isolation between users', () => {
    let ruleId: string;
    let txId: string;

    beforeAll(async () => {
      ruleId = (await addRule({ categoryId: food.id, matchType: 'contains', pattern: 'private' })).body.id;
      txId = (await addTx('private purchase')).body.id;
    });

    it('each user gets their own categories and sees none of the other user\'s rules', async () => {
      const b = await categories(asB);
      expect(b).toHaveLength(13);
      expect(b.map((c) => c.id)).not.toContain(food.id);
      expect((await asB(http().get('/rules')).expect(200)).body).toEqual([]);
    });

    it("user B cannot read, change or delete user A's categories and rules (404)", async () => {
      await asB(http().patch(`/categories/${food.id}`).send({ name: 'hacked' })).expect(404);
      await asB(http().delete(`/categories/${food.id}`)).expect(404);
      await asB(http().patch(`/rules/${ruleId}`).send({ pattern: 'x' })).expect(404);
      await asB(http().delete(`/rules/${ruleId}`)).expect(404);
    });

    it("user B cannot use user A's category on a rule or transaction", async () => {
      await asB(http().post('/rules').send({ categoryId: food.id, matchType: 'contains', pattern: 'x' })).expect(404);
      const acc = (await asB(http().post('/accounts').send({ name: 'B acc', type: 'cash' }))).body.id;
      await asB(http().post('/transactions').send({ accountId: acc, date: '2026-12-01', amount: -1, description: 'x', categoryId: food.id })).expect(404);
      await asB(http().post('/transactions/bulk-categorize').send({ transactionIds: [txId], categoryId: food.id })).expect(404);
    });

    it("bulk-categorising with user A's transaction ids does nothing for user B", async () => {
      const own = (await categories(asB))[0];
      const res = await asB(http().post('/transactions/bulk-categorize').send({ transactionIds: [txId], categoryId: own.id })).expect(200);
      expect(res.body.updated).toBe(0);
      expect((await getTx(txId)).categoryId).toBe(food.id); // unchanged
    });

    it("apply-rules for user B never touches user A's transactions", async () => {
      const res = await asB(http().post('/transactions/apply-rules')).expect(200);
      expect(res.body.updated).toBe(0);
    });
  });
});
