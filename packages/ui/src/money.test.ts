import { formatINR } from './money';
import { formatDayTime, formatRelative } from './datetime';

describe('formatINR (paise → ₹, integer only)', () => {
  it.each([
    [0, '₹0.00'],
    [5, '₹0.05'],
    [8500, '₹85.00'],
    [123450, '₹1,234.50'],
    [10000000, '₹1,00,000.00'],
    [1234567899, '₹1,23,45,678.99'],
    [-8500, '-₹85.00'],
  ])('%i → %s', (paise, expected) => {
    expect(formatINR(paise)).toBe(expected);
  });

  it('rejects floats and non-finite values', () => {
    expect(() => formatINR(85.5)).toThrow(RangeError);
    expect(() => formatINR(Number.NaN)).toThrow(RangeError);
    expect(() => formatINR(Number.MAX_SAFE_INTEGER + 2)).toThrow(RangeError);
  });
});

describe('datetime (Asia/Kolkata)', () => {
  it('formats day + 24h time in IST regardless of host TZ', () => {
    // 2026-12-15T16:30Z = Tue 22:00 IST
    expect(formatDayTime(new Date('2026-12-15T16:30:00Z'))).toBe('Tue 22:00');
  });
  it('formats relative durations', () => {
    const now = new Date('2026-12-15T10:00:00Z');
    expect(formatRelative(new Date('2026-12-15T13:00:00Z'), now)).toBe('in 3h');
    expect(formatRelative(new Date('2026-12-15T10:45:00Z'), now)).toBe('in 45m');
    expect(formatRelative(new Date('2026-12-15T09:00:00Z'), now)).toBe('');
  });
});
