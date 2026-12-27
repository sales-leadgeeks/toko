import { CreditCard, MessageCircle, RotateCcw, Truck } from 'lucide-react';
import { useTranslations } from 'next-intl';

/** What the store does for every order. Only list what the app really does. */
const features = [
  { key: 'shipping', icon: Truck },
  { key: 'payment', icon: CreditCard },
  { key: 'returns', icon: RotateCcw },
  { key: 'support', icon: MessageCircle },
] as const;

export function LandingFeatures() {
  const t = useTranslations('common.landing.features');
  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-bold tracking-tight">{t('title')}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="list">
        {features.map(({ key, icon: Icon }) => (
          <li key={key} className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-primary">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
            <h3 className="mb-1 text-sm font-bold text-foreground">{t(`${key}.title`)}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t(`${key}.description`)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
