import {
  type ColumnMapping,
  guessDateFormat,
  guessMapping,
  isRowError,
  parseAmountToMinor,
  parseDate,
  parseRow,
  withHashes,
} from './statement-parser.js';

describe('parseDate', () => {
  it('parses each supported format', () => {
    expect(parseDate('2026-12-01', 'YYYY-MM-DD')).toBe('2026-12-01');
    expect(parseDate('01/12/2026', 'DD/MM/YYYY')).toBe('2026-12-01');
    expect(parseDate('12/01/2026', 'MM/DD/YYYY')).toBe('2026-12-01');
    expect(parseDate('1-2-2026', 'DD-MM-YYYY')).toBe('2026-02-01');
    expect(parseDate('05-Mar-2026', 'DD-MMM-YYYY')).toBe('2026-03-05');
  });
  it('rejects impossible dates and wrong formats', () => {
    expect(parseDate('30/02/2026', 'DD/MM/YYYY')).toBeNull();
    expect(parseDate('2026-13-01', 'YYYY-MM-DD')).toBeNull();
    expect(parseDate('01/12/2026', 'YYYY-MM-DD')).toBeNull();
    expect(parseDate('', 'DD/MM/YYYY')).toBeNull();
    expect(parseDate('05-Foo-2026', 'DD-MMM-YYYY')).toBeNull();
  });
});

describe('parseAmountToMinor', () => {
  it('converts exactly, with no float error', () => {
    expect(parseAmountToMinor('19.99')).toBe(1999);
    expect(parseAmountToMinor('1,200.50')).toBe(120050);
    expect(parseAmountToMinor('₹ 450')).toBe(45000);
    expect(parseAmountToMinor('Rs. 1,00,000.00')).toBe(10000000);
  });
  it('handles signs and parentheses', () => {
    expect(parseAmountToMinor('-3.25')).toBe(-325);
    expect(parseAmountToMinor('(1200.50)')).toBe(-120050);
    expect(parseAmountToMinor('+7')).toBe(700);
  });
  it('respects zero-decimal currencies', () => {
    expect(parseAmountToMinor('500', 0)).toBe(500);
    expect(parseAmountToMinor('1.5', 0)).toBeNull();
  });
  it('rejects garbage and too many decimals', () => {
    for (const bad of ['', 'abc', '1.234', '1e5', '12-3', '--5']) expect(parseAmountToMinor(bad)).toBeNull();
  });
});

describe('guessDateFormat', () => {
  it('detects formats from samples', () => {
    expect(guessDateFormat(['2026-01-05'])).toBe('YYYY-MM-DD');
    expect(guessDateFormat(['05/01/2026', '25/01/2026'])).toBe('DD/MM/YYYY');
    expect(guessDateFormat(['01/25/2026'])).toBe('MM/DD/YYYY');
    expect(guessDateFormat(['05-Jan-2026'])).toBe('DD-MMM-YYYY');
    expect(guessDateFormat(['05/01/2026'])).toBe('DD/MM/YYYY'); // ambiguous: day-first default
  });
});

describe('guessMapping', () => {
  it('finds a debit/credit layout and ignores balance and value-date columns', () => {
    const headers = ['Txn Date', 'Value Date', 'Narration', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance'];
    const m = guessMapping(headers, [{ 'Txn Date': '05/01/2026' }])!;
    expect(m).toMatchObject({
      dateColumn: 'Txn Date',
      descriptionColumn: 'Narration',
      amountMode: 'debit_credit',
      debitColumn: 'Withdrawal Amt.',
      creditColumn: 'Deposit Amt.',
      dateFormat: 'DD/MM/YYYY',
    });
  });
  it('finds a single signed amount column', () => {
    const m = guessMapping(['Date', 'Description', 'Amount', 'Balance'], [{ Date: '2026-01-05' }])!;
    expect(m).toMatchObject({ amountMode: 'single', amountColumn: 'Amount', dateFormat: 'YYYY-MM-DD' });
  });
  it('returns null when the basics are missing', () => {
    expect(guessMapping(['Foo', 'Bar'], [])).toBeNull();
  });
});

describe('parseRow', () => {
  const single: ColumnMapping = {
    dateColumn: 'd', descriptionColumn: 'n', dateFormat: 'DD/MM/YYYY', amountMode: 'single', amountColumn: 'a',
  };
  const split: ColumnMapping = {
    dateColumn: 'd', descriptionColumn: 'n', dateFormat: 'DD/MM/YYYY', amountMode: 'debit_credit', debitColumn: 'dr', creditColumn: 'cr',
  };

  it('parses a single-column row', () => {
    expect(parseRow({ d: '05/01/2026', n: '  UPI  SWIGGY ', a: '-450.00' }, 2, single, 2)).toEqual({
      line: 2, date: '2026-01-05', amount: -45000, description: 'UPI SWIGGY',
    });
  });
  it('flips signs for statements where positive means spent', () => {
    const r = parseRow({ d: '05/01/2026', n: 'Shop', a: '100' }, 2, { ...single, invertSign: true }, 2);
    expect(r).toMatchObject({ amount: -10000 });
  });
  it('turns debit into negative and credit into positive', () => {
    expect(parseRow({ d: '05/01/2026', n: 'Rent', dr: '20,000.00', cr: '' }, 2, split, 2)).toMatchObject({ amount: -2000000 });
    expect(parseRow({ d: '05/01/2026', n: 'Salary', dr: '', cr: '80000' }, 2, split, 2)).toMatchObject({ amount: 8000000 });
  });
  it('explains why a row is rejected', () => {
    const msg = (rec: Record<string, string>, m = single) => {
      const r = parseRow(rec, 7, m, 2);
      return isRowError(r) ? r.message : 'ok';
    };
    expect(msg({ d: 'nope', n: 'x', a: '1' })).toMatch(/Invalid date/);
    expect(msg({ d: '05/01/2026', n: '  ', a: '1' })).toBe('Missing description');
    expect(msg({ d: '05/01/2026', n: 'x', a: 'abc' })).toMatch(/Invalid amount/);
    expect(msg({ d: '05/01/2026', n: 'x', a: '0' })).toBe('Amount is zero');
    expect(msg({ d: '05/01/2026', n: 'x', dr: '1', cr: '2' }, split)).toMatch(/both/);
  });
});

describe('withHashes', () => {
  const row = { line: 2, date: '2026-01-05', amount: -5000, description: 'Coffee' };

  it('gives identical rows in one file different hashes, so real repeat purchases survive', () => {
    const [a, b] = withHashes('acc', [row, { ...row, line: 3 }]);
    expect(a.hash).not.toBe(b.hash);
  });
  it('gives the same hashes when the same file is imported again', () => {
    const first = withHashes('acc', [row, { ...row, line: 3 }]).map((r) => r.hash);
    const again = withHashes('acc', [row, { ...row, line: 9 }]).map((r) => r.hash);
    expect(again).toEqual(first);
  });
  it('ignores case and spacing, and differs per account', () => {
    const [x] = withHashes('acc', [{ ...row, description: 'COFFEE ' }]);
    const [y] = withHashes('acc', [row]);
    const [z] = withHashes('other', [row]);
    expect(x.hash).toBe(y.hash);
    expect(z.hash).not.toBe(y.hash);
  });
});
