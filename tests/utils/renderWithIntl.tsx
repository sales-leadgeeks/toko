import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';

import { TEST_MESSAGES } from './next-intl-mock';

import type { Locale } from '@/i18n/config';
import { FORMATS, TIME_ZONE } from '@/i18n/formats';

interface RenderWithIntlOptions extends Omit<RenderOptions, 'wrapper'> {
  locale?: Locale;
  wrapper?: (props: { children: ReactNode }) => ReactElement;
  /** Fills the query cache before the first render. */
  prepare?: (queryClient: QueryClient) => void;
}

/**
 * Renders `ui` inside the real `NextIntlClientProvider` with the real catalog for `locale`
 * (default `id`), with a fresh query client as every page has one. Use it for `en` assertions;
 * the global mock already renders `id` without it.
 */
export function renderWithIntl(
  ui: ReactElement,
  { locale = 'id', wrapper: Wrapper, prepare, ...options }: RenderWithIntlOptions = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  prepare?.(queryClient);
  function IntlWrapper({ children }: { children: ReactNode }) {
    const content = Wrapper ? <Wrapper>{children}</Wrapper> : children;
    return (
      <NextIntlClientProvider
        locale={locale}
        messages={TEST_MESSAGES[locale]}
        timeZone={TIME_ZONE}
        formats={FORMATS}
      >
        <QueryClientProvider client={queryClient}>{content}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  }

  return render(ui, { wrapper: IntlWrapper, ...options });
}
