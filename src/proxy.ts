import { NextRequest, NextResponse } from 'next/server';

import {
  DEFAULT_LOCALE,
  isLocale,
  LEGACY_LOCALE_PATH_RE,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_HEADER,
  LOCALE_PATH_RE,
  stripLocalePrefix,
  type Locale,
} from '@/i18n/config';
import { contentSecurityPolicy, createNonce } from '@/shared/security/csp';

const CSP_HEADER = 'Content-Security-Policy';

function setLocaleCookie(request: NextRequest, response: NextResponse, locale: Locale) {
  response.cookies.set(LOCALE_COOKIE, locale, {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
  });
}

/**
 * Request headers for the page: its locale, and the policy with this request's nonce, which Next.js
 * reads to put the nonce on its script tags. `x-nonce` is for our own inline scripts.
 */
function pageHeaders(request: NextRequest, locale: Locale, nonce: string, policy: string): Headers {
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER, locale);
  headers.set('x-nonce', nonce);
  headers.set(CSP_HEADER, policy);
  return headers;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;

  // Legacy locale prefixes were dropped: send them to the unprefixed (default locale) page.
  if (LEGACY_LOCALE_PATH_RE.test(pathname)) {
    // Set the pathname on a clone: new URL('//host/...', base) would leave the origin.
    const target = request.nextUrl.clone();
    target.pathname = stripLocalePrefix(pathname);
    const response = NextResponse.redirect(target, 308);
    if (!isLocale(cookieLocale)) setLocaleCookie(request, response, DEFAULT_LOCALE);
    return response;
  }

  const prefixed = pathname.match(LOCALE_PATH_RE)?.[1];
  const locale = [prefixed, cookieLocale].find(isLocale) ?? DEFAULT_LOCALE;
  const nonce = createNonce();
  const policy = contentSecurityPolicy(nonce);
  const init = { request: { headers: pageHeaders(request, locale, nonce, policy) } };

  let response: NextResponse;
  if (isLocale(prefixed)) {
    const url = request.nextUrl.clone();
    url.pathname = stripLocalePrefix(pathname);
    response = NextResponse.rewrite(url, init);
  } else {
    response = NextResponse.next(init);
  }
  response.headers.set(CSP_HEADER, policy);
  setLocaleCookie(request, response, locale);
  return response;
}

// Everything that can answer with a page, so none is served without the policy. Files are named one
// by one, not by extension: a product slug may end in `.js` or `.png`. A new file in `public/` that is
// missing here still works; tests/proxy/security-headers.test.ts asks to add it.
export const config = {
  matcher: [
    '/((?!api(?:/|$)|_next/static|_next/image|(?:apple-touch-icon\\.png|icon-[\\w-]+\\.(?:png|svg)|manifest\\.json|mockServiceWorker\\.js|robots\\.txt|sitemap\\.xml|serwist/sw\\.js(?:\\.map)?)$).*)',
  ],
};
