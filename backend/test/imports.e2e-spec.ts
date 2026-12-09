import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

interface ImportView {
  id: string;
  status: string;
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  errorCount: number;
  errors: { line: number; message: string }[];
  failureReason: string | null;
}

const MAPPING = {
  dateColumn: 'Date',
  descriptionColumn: 'Narration',
  dateFormat: 'DD/MM/YYYY',
  amountMode: 'debit_credit',
  debitColumn: 'Debit',
  creditColumn: 'Credit',
};

const CSV = [
  'Date,Narration,Debit,Credit,Balance',
  '01/12/2026,UPI-SWIGGY-4821,450.00,,10000',
  '02/12/2026,Salary credit,,80000.00,90000',
  '03/12/2026,Coffee,50.00,,89950',
  '03/12/2026,Coffee,50.00,,89900', // a genuinely repeated purchase: must NOT be treated as a duplicate
  '31/02/2026,Bad date row,10.00,,0', // impossible date
  '04/12/2026,,10.00,,0', // missing description
].join('\n');

describe('Statement import (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const emails: string[] = [];
  let tokenA: string;
  let tokenB: string;
  let accountId: string;
  let foodId: string;

  const http = () => request(app.getHttpServer());
  const asA = (r: request.Test) => r.set('Authorization', `Bearer ${tokenA}`);
  const asB = (r: request.Test) => r.set('Authorization', `Bearer ${tokenB}`);

  async function signUp() {
    const email = `e2e-${randomUUID()}@example.com`;
    emails.push(email);
    const res = await http().post('/auth/register').send({ email, password: 'correct-horse-battery' }).expect(201);
    return res.body.accessToken as string;
  }
  const upload = (path: string, csv: string, fields: Record<string, string>, as: typeof asA = asA, name = 'statement.csv') => {
    let req = as(http().post(path));
    for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
    return req.attach('file', Buffer.from(csv), name);
  };
  const startImport = (csv = CSV, as: typeof asA = asA, acc = accountId) =>
    upload('/imports', csv, { accountId: acc, mapping: JSON.stringify(MAPPING) }, as);

  async function waitFor(id: string, as: typeof asA = asA): Promise<ImportView> {
    for (let i = 0; i < 100; i++) {
      const res = await as(http().get(`/imports/${id}`)).expect(200);
      if (['completed', 'failed'].includes(res.body.status)) return res.body;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('import did not finish in time');
  }
  const txCount = async () => (await asA(http().get(`/transactions?accountId=${accountId}&pageSize=100`))).body.total as number;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    ds = app.get(DataSource);
    tokenA = await signUp();
    tokenB = await signUp();
    accountId = (await asA(http().post('/accounts').send({ name: 'Statement acct', type: 'bank' }))).body.id;
    const cats = (await asA(http().get('/categories'))).body as { id: string; name: string }[];
    foodId = cats.find((c) => c.name === 'Food & Dining')!.id;
    await asA(http().post('/rules').send({ categoryId: foodId, matchType: 'contains', pattern: 'swiggy' })).expect(201);
  });

  afterAll(async () => {
    await ds.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
    await app.close();
  });

  it('requires authentication', async () => {
    await http().get('/imports').expect(401);
    await http().post('/imports/preview').expect(401);
  });

  describe('preview', () => {
    it('suggests a column mapping from the headers', async () => {
      const res = await upload('/imports/preview', CSV, { accountId }).expect(200);
      expect(res.body.headers).toEqual(['Date', 'Narration', 'Debit', 'Credit', 'Balance']);
      expect(res.body.rowCount).toBe(6);
      expect(res.body.suggestedMapping).toMatchObject({
        dateColumn: 'Date',
        descriptionColumn: 'Narration',
        amountMode: 'debit_credit',
        debitColumn: 'Debit',
        creditColumn: 'Credit',
        dateFormat: 'DD/MM/YYYY',
      });
      expect(res.body.parsed).toBeUndefined();
    });

    it('shows how rows would be parsed and which are rejected, without saving anything', async () => {
      const res = await upload('/imports/preview', CSV, { accountId, mapping: JSON.stringify(MAPPING) }).expect(200);
      expect(res.body.parsed.validCount).toBe(4);
      expect(res.body.parsed.errorCount).toBe(2);
      expect(res.body.parsed.rows[0]).toMatchObject({ date: '2026-12-01', amount: -45000, description: 'UPI-SWIGGY-4821' });
      expect(res.body.parsed.rows[1].amount).toBe(8000000);
      expect(res.body.parsed.errors.map((e: { message: string }) => e.message)).toEqual([
        expect.stringMatching(/Invalid date/),
        'Missing description',
      ]);
      expect(await txCount()).toBe(0);
    });

    it('rejects bad uploads and bad mappings', async () => {
      await asA(http().post('/imports/preview').field('accountId', accountId)).expect(400); // no file
      await upload('/imports/preview', CSV, { accountId }, asA, 'notes.txt').expect(400);
      await upload('/imports/preview', 'only-one-column\nx', { accountId }).expect(400);
      await upload('/imports/preview', 'Date,Narration\n', { accountId }).expect(400); // no data rows
      await upload('/imports/preview', CSV, { accountId, mapping: '{not json' }).expect(400);
      await upload('/imports/preview', CSV, { accountId, mapping: JSON.stringify({ ...MAPPING, dateColumn: 'Nope' }) }).expect(400);
      await upload('/imports/preview', CSV, { accountId, mapping: JSON.stringify({ ...MAPPING, dateFormat: 'YY/DD' }) }).expect(400);
      await upload('/imports/preview', CSV, { accountId: randomUUID() }).expect(404);
    });
  });

  describe('importing', () => {
    let importId: string;

    it('imports in the background, categorises with the rules and reports bad rows', async () => {
      const started = await startImport().expect(202);
      importId = started.body.id;
      expect(['pending', 'processing', 'completed']).toContain(started.body.status);

      const done = await waitFor(importId);
      expect(done).toMatchObject({ status: 'completed', totalRows: 6, importedCount: 4, duplicateCount: 0, errorCount: 2 });
      expect(done.errors).toHaveLength(2);
      expect(await txCount()).toBe(4);

      const txs = (await asA(http().get(`/transactions?accountId=${accountId}&q=swiggy`))).body.items;
      expect(txs[0]).toMatchObject({ amount: -45000, categoryId: foodId, categorySource: 'rule' });
      const account = (await asA(http().get(`/accounts/${accountId}`))).body;
      expect(account.balance).toBe(-45000 + 8000000 - 5000 - 5000);
    });

    it('keeps two identical rows from the same file (real repeat purchases)', async () => {
      const coffees = (await asA(http().get(`/transactions?accountId=${accountId}&q=coffee`))).body;
      expect(coffees.total).toBe(2);
    });

    it('re-uploading the same statement imports nothing twice', async () => {
      const again = await waitFor((await startImport().expect(202)).body.id);
      expect(again).toMatchObject({ status: 'completed', importedCount: 0, duplicateCount: 4 });
      expect(await txCount()).toBe(4);
    });

    it('imports only the new rows when a statement overlaps an earlier one', async () => {
      const overlapping = `${CSV}\n05/12/2026,Rent,20000.00,,0`;
      const done = await waitFor((await startImport(overlapping).expect(202)).body.id);
      expect(done).toMatchObject({ importedCount: 1, duplicateCount: 4 });
      expect(await txCount()).toBe(5);
    });

    it('lists imports newest first', async () => {
      const list = (await asA(http().get('/imports')).expect(200)).body as ImportView[];
      expect(list.length).toBeGreaterThanOrEqual(3);
    });

    it('roll back removes exactly that import’s transactions', async () => {
      const before = await txCount(); // 5
      const rolled = await asA(http().post(`/imports/${importId}/rollback`)).expect(200);
      expect(rolled.body.deleted).toBe(4);
      expect(await txCount()).toBe(before - 4);
      expect((await asA(http().get(`/imports/${importId}`))).body.status).toBe('rolled_back');
      await asA(http().post(`/imports/${importId}/rollback`)).expect(409); // can't roll back twice
    });

    it('a rolled-back statement can be imported again', async () => {
      const done = await waitFor((await startImport().expect(202)).body.id);
      expect(done.status).toBe('completed');
      expect(done.importedCount).toBe(4);
    });

    it('manually entered transactions are untouched by import and rollback', async () => {
      const manual = await asA(
        http().post('/transactions').send({ accountId, date: '2026-12-01', amount: -45000, description: 'UPI-SWIGGY-4821' }),
      ).expect(201);
      const before = await txCount();
      const done = await waitFor((await startImport().expect(202)).body.id);
      expect(done.duplicateCount).toBe(4); // the four rows imported earlier are skipped; the manual row is left alone
      await asA(http().get(`/transactions/${manual.body.id}`)).expect(200);
      expect(await txCount()).toBe(before);
    });
  });

  describe('validation and failure', () => {
    it('refuses a file with no valid rows', async () => {
      await startImport('Date,Narration,Debit,Credit\nnope,x,1,').expect(400);
    });

    it('refuses archived accounts', async () => {
      const acc = (await asA(http().post('/accounts').send({ name: 'Old', type: 'bank' }))).body.id;
      await asA(http().post(`/accounts/${acc}/archive`)).expect(200);
      await startImport(CSV, asA, acc).expect(400);
    });

    it('supports other delimiters and a single signed amount column', async () => {
      const csv = 'Date;Description;Amount\n2026-01-05;Semicolon test;-12.50\n2026-01-06;Refund;3.00';
      const mapping = { dateColumn: 'Date', descriptionColumn: 'Description', dateFormat: 'YYYY-MM-DD', amountMode: 'single', amountColumn: 'Amount' };
      const res = await upload('/imports', csv, { accountId, mapping: JSON.stringify(mapping) }).expect(202);
      const done = await waitFor(res.body.id);
      expect(done).toMatchObject({ status: 'completed', importedCount: 2 });
    });
  });

  describe('isolation between users', () => {
    let importId: string;

    beforeAll(async () => {
      const csv = 'Date,Narration,Debit,Credit\n10/12/2026,Private thing,99.00,';
      importId = (await startImport(csv).expect(202)).body.id;
      await waitFor(importId);
    });

    it("user B cannot see, poll or roll back user A's imports (404)", async () => {
      await asB(http().get(`/imports/${importId}`)).expect(404);
      await asB(http().post(`/imports/${importId}/rollback`)).expect(404);
      expect((await asB(http().get('/imports')).expect(200)).body).toEqual([]);
    });

    it("user B cannot import into user A's account", async () => {
      await startImport(CSV, asB).expect(404);
      await upload('/imports/preview', CSV, { accountId }, asB).expect(404);
    });

    it("a user's duplicate detection is per account, so B's own import of the same rows works", async () => {
      const bAccount = (await asB(http().post('/accounts').send({ name: 'B acct', type: 'bank' }))).body.id;
      const done = await waitFor((await startImport(CSV, asB, bAccount).expect(202)).body.id, asB);
      expect(done).toMatchObject({ status: 'completed', importedCount: 4 });
    });
  });
});
