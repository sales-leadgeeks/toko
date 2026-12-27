const BROWSERS: ReadonlyArray<[RegExp, string]> = [
  [/Edg(?:e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Version\/.*Safari\//, 'Safari'],
];

const SYSTEMS: ReadonlyArray<[RegExp, string]> = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'Mac'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

function match(rules: ReadonlyArray<[RegExp, string]>, userAgent: string) {
  return rules.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}

/** The browser and system named by a user agent; null for what cannot be recognized. */
export function describeUserAgent(userAgent: string): {
  browser: string | null;
  system: string | null;
} {
  return { browser: match(BROWSERS, userAgent), system: match(SYSTEMS, userAgent) };
}
