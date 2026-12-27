import { describe, expect, it } from 'vitest';

import { formatVariantAttributes, parseVariantAttributes } from './variant-attributes';

describe('variant attributes', () => {
  it.each([
    [{}, ''],
    [{ size: 'L', color: 'Natural Titanium' }, 'size: L, color: Natural Titanium'],
    [{ ratio: '16:9' }, 'ratio: 16:9'],
    [{ size: 42 }, '{"size":42}'],
    [{ note: 'a, b' }, '{"note":"a, b"}'],
    [{ size: '' }, '{"size":""}'],
  ])('%o is shown as %s and read back unchanged', (attributes, text) => {
    expect(formatVariantAttributes(attributes)).toBe(text);
    expect(parseVariantAttributes(text)).toEqual(attributes);
  });

  it.each(['L', 'size:', ': L', 'size: L,', 'size: L, size: M', '{"size"', '[1]', '{}x'])(
    'refuses "%s"',
    (text) => expect(parseVariantAttributes(text)).toBeNull(),
  );
});
