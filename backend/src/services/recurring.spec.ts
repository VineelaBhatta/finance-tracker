import { detectRecurring, normaliseName } from './recurring.js';

const pay = (description: string, date: string, amount: number) => ({ description, date, amount });
const TODAY = '2026-12-09';

describe('normaliseName', () => {
  it('groups the same merchant written differently', () => {
    expect(normaliseName('UPI-NETFLIX-4821')).toBe('upi netflix');
    expect(normaliseName('NETFLIX.COM 9930')).toBe('netflix com');
    expect(normaliseName('  Spotify   India ')).toBe('spotify india');
    expect(normaliseName('12345')).toBe('');
  });
});

describe('detectRecurring', () => {
  const netflix = [
    pay('NETFLIX.COM', '2026-09-15', 64_900),
    pay('NETFLIX.COM', '2026-10-15', 64_900),
    pay('NETFLIX.COM', '2026-11-15', 64_900),
  ];

  it('finds a monthly subscription, its cost and the next expected date', () => {
    const [item] = detectRecurring(netflix, TODAY);
    expect(item).toMatchObject({
      name: 'NETFLIX.COM', frequency: 'monthly', occurrences: 3, averageAmount: 64_900, lastDate: '2026-11-15', monthlyCost: 64_900,
    });
    expect(item.nextExpected).toBe('2026-12-15'); // 30 days after 15 Nov
  });

  it('needs at least three payments', () => {
    expect(detectRecurring(netflix.slice(0, 2), TODAY)).toEqual([]);
  });

  it('ignores payments whose amount keeps changing, even if on a schedule', () => {
    const variable = [pay('ELECTRICITY', '2026-09-07', 110_000), pay('ELECTRICITY', '2026-10-07', 190_000), pay('ELECTRICITY', '2026-11-07', 130_000)];
    expect(detectRecurring(variable, TODAY)).toEqual([]);
  });

  it('ignores a steady amount that is not on a schedule', () => {
    const random = [pay('COFFEE', '2026-11-02', 15_000), pay('COFFEE', '2026-11-04', 15_000), pay('COFFEE', '2026-11-20', 15_000), pay('COFFEE', '2026-12-01', 15_000)];
    expect(detectRecurring(random, TODAY)).toEqual([]);
  });

  it('groups differently-written descriptions of the same payment', () => {
    const mixed = [pay('ACT FIBERNET 1111', '2026-09-09', 104_900), pay('ACT FIBERNET 2222', '2026-10-09', 104_900), pay('ACT FIBERNET 3333', '2026-11-09', 104_900)];
    expect(detectRecurring(mixed, TODAY)).toHaveLength(1);
  });

  it('tolerates a small drift in the amount (a price rise)', () => {
    const rise = [pay('SPOTIFY', '2026-09-17', 11_900), pay('SPOTIFY', '2026-10-17', 11_900), pay('SPOTIFY', '2026-11-17', 13_900)];
    expect(detectRecurring(rise, TODAY)).toHaveLength(1);
  });

  it('finds weekly payments and converts them to a monthly cost', () => {
    const weekly = ['2026-11-11', '2026-11-18', '2026-11-25', '2026-12-02'].map((d) => pay('MILK DELIVERY', d, 20_000));
    const [item] = detectRecurring(weekly, TODAY);
    expect(item).toMatchObject({ frequency: 'weekly', occurrences: 4 });
    expect(item.monthlyCost).toBe(Math.round((20_000 * 52) / 12));
  });

  it('drops a pattern that stopped long ago', () => {
    const old = [pay('GYM', '2026-01-05', 150_000), pay('GYM', '2026-02-05', 150_000), pay('GYM', '2026-03-05', 150_000)];
    expect(detectRecurring(old, TODAY)).toEqual([]);
  });

  it('tolerates one missed month in an otherwise regular series', () => {
    const missed = [pay('RENT', '2026-06-03', 2_200_000), pay('RENT', '2026-07-03', 2_200_000), pay('RENT', '2026-08-03', 2_200_000), pay('RENT', '2026-10-03', 2_200_000), pay('RENT', '2026-11-03', 2_200_000)];
    // The 61-day gap is one irregular gap out of four, which is within the 30% allowance.
    expect(detectRecurring(missed, TODAY)).toHaveLength(1);
  });

  it('orders by monthly cost, biggest first', () => {
    const rent = ['2026-09-03', '2026-10-03', '2026-11-03'].map((d) => pay('RENT', d, 2_200_000));
    expect(detectRecurring([...netflix, ...rent], TODAY).map((i) => i.name)).toEqual(['RENT', 'NETFLIX.COM']);
  });

  it('returns nothing for no data', () => {
    expect(detectRecurring([], TODAY)).toEqual([]);
  });
});
