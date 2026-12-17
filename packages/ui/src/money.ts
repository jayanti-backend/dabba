/**
 * Format integer paise as Indian rupees: 123450 → "₹1,234.50", 1234567800 → "₹1,23,45,678.00".
 * Integer arithmetic only (ui-system.md P3). Throws on non-integer input so float money never renders.
 */
export function formatINR(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`formatINR expects integer paise, got ${String(paise)}`);
  }
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const fraction = abs % 100;
  const rupees = (abs - fraction) / 100; // exact: abs - fraction is a multiple of 100
  const digits = String(rupees);
  let grouped = digits;
  if (digits.length > 3) {
    const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${head},${digits.slice(-3)}`;
  }
  return `${negative ? '-' : ''}₹${grouped}.${String(fraction).padStart(2, '0')}`;
}
