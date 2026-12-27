import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { getLocale, getTranslations } from 'next-intl/server';

import { isLocale, type Locale } from '@/i18n/config';
import { serverCatalogApi } from '@/lib/api/server-catalog';
import { isOgPage } from '@/shared/seo/og';

const brand = 'toko';
const MAX_TITLE_LENGTH = 120;
const PRODUCT_SLUG = /^[\w-][\w.-]{0,199}$/;

/** The page or product of the address (see `ogImageUrl`), or the shop itself for anything else. */
async function titleOf(searchParams: URLSearchParams, locale: Locale): Promise<string> {
  const page = searchParams.get('page');
  if (isOgPage(page)) {
    const t = await getTranslations({ locale, namespace: 'seo' });
    return page === 'products' ? t('products.title') : t(`pages.${page}.title`);
  }

  const slug = searchParams.get('product');
  if (!slug || !PRODUCT_SLUG.test(slug)) return brand;
  try {
    return (await serverCatalogApi.getProduct(slug)).title;
  } catch {
    // Unknown product or no answer from the API: a share image must not fail.
    return brand;
  }
}

function shorten(title: string): string {
  return title.length > MAX_TITLE_LENGTH ? `${title.slice(0, MAX_TITLE_LENGTH - 1)}…` : title;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  // `/api` bypasses the proxy, so non-default locales arrive as `?locale=` (see ogImageUrl).
  const requestedLocale = searchParams.get('locale');
  const locale = isLocale(requestedLocale) ? requestedLocale : await getLocale();
  const t = await getTranslations({ locale, namespace: 'seo.og' });
  const title = shorten(await titleOf(searchParams, locale));

  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          height: '100%',
          width: '100%',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #1f2937, #111827)',
          color: '#f9fafb',
          padding: '72px',
          fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        <div
          style={{
            fontSize: 36,
            fontWeight: 600,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            opacity: 0.8,
          }}
        >
          {brand}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
          <h1
            style={{
              margin: 0,
              fontSize: title.length > 32 ? 72 : 88,
              fontWeight: 700,
              lineHeight: 1.05,
              maxWidth: '900px',
            }}
          >
            {title}
          </h1>
        </div>
        <div style={{ fontSize: 24, opacity: 0.7 }}>{t('tagline')}</div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
}
