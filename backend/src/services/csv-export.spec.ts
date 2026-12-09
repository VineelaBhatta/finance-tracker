import { escapeCell, formatMinor, toCsv } from './csv-export.js';

describe('escapeCell', () => {
  it('leaves ordinary text alone and quotes commas, quotes and newlines', () => {
    expect(escapeCell('Groceries')).toBe('Groceries');
    expect(escapeCell('Rent, March')).toBe('"Rent, March"');
    expect(escapeCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCell('two\nlines')).toBe('"two\nlines"');
  });

  it.each(['=SUM(A1:A9)', '+91 98765', '-cmd|calc', '@import', '\tx', '\rx'])('neutralises the formula-like cell %j', (cell) => {
    expect(escapeCell(cell).replace(/^"/, '').startsWith("'")).toBe(true);
  });

  it('does not touch a hyphen or digit in the middle of text', () => {
    expect(escapeCell('UPI-SWIGGY-4821')).toBe('UPI-SWIGGY-4821');
  });
});

describe('formatMinor', () => {
  it('formats exactly, with no floating point', () => {
    expect(formatMinor(120050, 2)).toBe('1200.50');
    expect(formatMinor(-120050, 2)).toBe('-1200.50');
    expect(formatMinor(5, 2)).toBe('0.05');
    expect(formatMinor(-5, 2)).toBe('-0.05');
    expect(formatMinor(1999, 2)).toBe('19.99');
    expect(formatMinor(0, 2)).toBe('0.00');
    expect(formatMinor(500, 0)).toBe('500');
  });
});

describe('toCsv', () => {
  it('starts with a BOM and uses CRLF line endings', () => {
    const csv = toCsv(['A', 'B'], [['1', 'x,y']]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toBe('A,B\r\n1,"x,y"\r\n');
  });

  it('guards free text but writes our own numbers untouched, so negative amounts stay numeric', () => {
    const csv = toCsv(['Description', 'Amount'], [['=EVIL()', { number: '-1200.50' }], ['Rent', { number: '22000.00' }]]);
    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines[1]).toBe("'=EVIL(),-1200.50"); // text neutralised, number intact
    expect(lines[2]).toBe('Rent,22000.00');
  });
});
