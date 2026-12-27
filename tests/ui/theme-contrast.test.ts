import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

/** Checks the palette in globals.css against WCAG 2.2 AA contrast, for both themes. */
const css = readFileSync('src/app/globals.css', 'utf8');

type Hsl = [h: number, s: number, l: number];

function palette(selector: ':root' | '.dark'): Record<string, Hsl> {
  const start = css.indexOf(`\n${selector} {`);
  const block = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+): ([\d.]+) ([\d.]+)% ([\d.]+)%/g)].map(([, name, h, s, l]) => [
      name,
      [Number(h), Number(s) / 100, Number(l) / 100] as Hsl,
    ]),
  );
}

function luminance([h, s, l]: Hsl): number {
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}

function contrast(a: Hsl, b: Hsl): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const TEXT: [foreground: string, backgrounds: string[]][] = [
  ['foreground', ['background', 'card', 'muted']],
  ['muted-foreground', ['background', 'card', 'muted', 'accent', 'secondary']],
  ['primary', ['background', 'card', 'accent']],
  ['primary-foreground', ['primary']],
  ['secondary-foreground', ['secondary']],
  ['accent-foreground', ['accent']],
  ['popover-foreground', ['popover']],
  ['destructive', ['background', 'card']],
  ['destructive-foreground', ['destructive']],
  ['success', ['background', 'card', 'success-soft']],
  ['background', ['success']],
  ['warning', ['background', 'card', 'warning-soft']],
  ['background', ['warning']],
  ['info', ['background', 'card', 'info-soft']],
  ['background', ['info']],
  ['danger', ['background', 'card', 'danger-soft']],
  ['background', ['danger']],
];
const CONTROLS: typeof TEXT = [
  ['ring', ['background', 'card']],
  ['input', ['background', 'card']],
];

describe.each([':root', '.dark'] as const)('%s palette', (selector) => {
  const colors = palette(selector);
  const pairs = (rows: typeof TEXT) =>
    rows.flatMap(([foreground, backgrounds]) => backgrounds.map((bg) => [foreground, bg] as const));

  it.each(pairs(TEXT))('text %s on %s has at least 4.5:1', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(pairs(CONTROLS))('control edge %s on %s has at least 3:1', (edge, background) => {
    expect(contrast(colors[edge], colors[background])).toBeGreaterThanOrEqual(3);
  });
});
