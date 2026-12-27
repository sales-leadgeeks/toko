/**
 * Removes personal data and secrets from anything sent to analytics or monitoring. Query strings go
 * entirely: they carry reset and verification tokens, addresses and search terms.
 */
const PRIVATE_KEY =
  /e-?mail|phone|token|password|secret|authorization|cookie|address|receiver|recipient|postal|latitude|longitude|tracking_?number|^(name|query|search|note|notes)$/i;

const PATTERNS: [RegExp, string][] = [
  [/(https?:\/\/[^\s?#"']*)[?#][^\s"']*/gi, '$1'],
  [/([\w/-])\?[\w.~%-]+=[^\s"']*/g, '$1'],
  [/[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi, '[email]'],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[token]'],
  [/\bBearer\s+\S+/gi, 'Bearer [token]'],
  [/(?:\+62|\b62|\b0)8\d{7,11}\b/g, '[phone]'],
];

export function scrubText(text: string): string {
  return PATTERNS.reduce((result, [pattern, replacement]) => {
    return result.replace(pattern, replacement);
  }, text);
}

const MAX_DEPTH = 6;

/** Deep copy without private keys, and with every string scrubbed. */
export function scrubData<T>(value: T, depth = 0): T {
  if (typeof value === 'string') return scrubText(value) as T;
  if (typeof value !== 'object' || value === null) return value;
  if (depth >= MAX_DEPTH) return undefined as T;
  if (Array.isArray(value)) return value.map((item) => scrubData(item, depth + 1)) as T;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !PRIVATE_KEY.test(key))
      .map(([key, item]) => [key, scrubData(item, depth + 1)]),
  ) as T;
}
