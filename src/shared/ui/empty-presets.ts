import type { EmptyStateProps } from './EmptyState';

type EmptyPreset = 'cart' | 'orders' | 'favorites';

/** Keys under `common.empty` in the message catalogs. */
export type EmptyPresetKey = `${EmptyPreset}.${'title' | 'description' | 'cta'}`;

/**
 * The `common.empty` translator: `useTranslations('common.empty')` in client components,
 * `await getTranslations('common.empty')` in server components.
 */
export type EmptyPresetTranslator = (key: EmptyPresetKey) => string;

/**
 * Without a translator the presets return the message paths, mirroring next-intl's own
 * missing-message fallback; every UI caller passes its `common.empty` translator.
 */
const messagePath: EmptyPresetTranslator = (key) => `common.empty.${key}`;

function preset(t: EmptyPresetTranslator, name: EmptyPreset): EmptyStateProps {
  return {
    title: t(`${name}.title`),
    description: t(`${name}.description`),
    cta: { label: t(`${name}.cta`), href: '/products' },
  };
}

export function emptyCart(t: EmptyPresetTranslator = messagePath): EmptyStateProps {
  return preset(t, 'cart');
}

export function emptyOrders(t: EmptyPresetTranslator = messagePath): EmptyStateProps {
  return preset(t, 'orders');
}

export function emptyFavorites(t: EmptyPresetTranslator = messagePath): EmptyStateProps {
  return preset(t, 'favorites');
}
