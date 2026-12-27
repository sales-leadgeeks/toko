import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const LANDING_DIR = join(process.cwd(), 'src/components/landing');
const ROUTES_DIR = join(process.cwd(), 'src/app/(storefront)');

/** Every literal internal href in the landing components, with its file. */
const links = readdirSync(LANDING_DIR)
  .filter((file) => file.endsWith('.tsx'))
  .flatMap((file) => {
    const source = readFileSync(join(LANDING_DIR, file), 'utf8');
    return [...source.matchAll(/href(?:=|: )["'](\/[^"']*)["']/g)].map((match) => ({
      file,
      href: match[1],
    }));
  });

describe('landing page links', () => {
  it('finds the hard-coded links', () => {
    // Guards the scan itself: the hero alone has four shortcuts and two buttons.
    expect(links.length).toBeGreaterThanOrEqual(6);
  });

  it.each(links)('$file links to $href, which exists', ({ href }) => {
    expect(existsSync(join(ROUTES_DIR, href, 'page.tsx'))).toBe(true);
    // Stores differ in what they sell, and the API has no discount filter, so no literal filters.
    expect(href).not.toContain('?');
  });
});
