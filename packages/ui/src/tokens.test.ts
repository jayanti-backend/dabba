// @vitest-environment node
// UI-T-01: every colour pair used by components meets WCAG 2.1 AA (ui-system.md §3.2).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8');
const tokens = Object.fromEntries(
  [...css.matchAll(/--dabba-([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
) as Record<string, string>;

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
const t = (name: string): string => {
  if (name.startsWith('#')) return name;
  const v = tokens[name];
  if (!v) throw new Error(`missing token ${name}`);
  return v;
};

const TEXT = 4.5;
const UI = 3.0;
const pairs: Array<[string, string, number]> = [
  ['text', 'bg', TEXT],
  ['text', 'surface-alt', TEXT],
  ['text-muted', 'bg', TEXT],
  ['text-muted', 'surface-alt', TEXT],
  ['#ffffff', 'primary', TEXT],
  ['#ffffff', 'primary-strong', TEXT],
  ['primary', 'bg', TEXT],
  ['primary', 'surface', TEXT],
  ['text', 'accent', TEXT],
  ['#ffffff', 'success', TEXT],
  ['success', 'bg', TEXT],
  ['success-chip', 'success-bg', TEXT],
  ['warning-text', 'warning-bg', TEXT],
  ['#ffffff', 'danger', TEXT],
  ['danger-text', 'danger-bg', TEXT],
  ['info-text', 'info-bg', TEXT],
  ['conflict-text', 'conflict-bg', TEXT],
  ['disabled-text', 'disabled-bg', TEXT],
  ['side-text', 'side-bg', TEXT],
  ['side-group', 'side-bg', TEXT],
  ['#ffffff', 'side-bg', UI],
  ['border', 'bg', UI],
  ['border', 'surface', UI],
  ['info', 'bg', UI],
  ['info', 'surface-alt', UI],
];

describe('token contrast (UI-T-01)', () => {
  it.each(pairs)('%s on %s ≥ %d', (fg, bg, min) => {
    expect(ratio(t(fg), t(bg))).toBeGreaterThanOrEqual(min);
  });
});
