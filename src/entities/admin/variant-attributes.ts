/**
 * Variant attributes as staff type them: `size: L, color: Black`. The API stores a free-form JSON
 * object, so anything that does not fit this notation (numbers, nested values, commas) is shown and
 * accepted as JSON instead and never changes shape by being opened and saved.
 */

function isPlain(text: string, forbidden: RegExp): boolean {
  return text.length > 0 && text === text.trim() && !forbidden.test(text);
}

export function formatVariantAttributes(attributes: Record<string, unknown> | null | undefined) {
  const entries = Object.entries(attributes ?? {});
  if (entries.length === 0) return '';
  const simple = entries.every(
    ([key, value]) => isPlain(key, /[,:{]/) && typeof value === 'string' && isPlain(value, /[,\n]/),
  );
  return simple
    ? entries.map(([key, value]) => `${key}: ${value}`).join(', ')
    : JSON.stringify(attributes);
}

/** `null` when the text is neither pairs nor a JSON object. */
export function parseVariantAttributes(text: string): Record<string, unknown> | null {
  const raw = text.trim();
  if (!raw) return {};
  if (raw.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  const attributes: Record<string, string> = {};
  for (const pair of raw.split(',')) {
    const separator = pair.indexOf(':');
    const key = pair.slice(0, Math.max(0, separator)).trim();
    const value = pair.slice(separator + 1).trim();
    if (!key || !value || key in attributes) return null;
    attributes[key] = value;
  }
  return attributes;
}
