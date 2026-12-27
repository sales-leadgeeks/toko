'use client';

import { useTranslations } from 'next-intl';
import { Fragment } from 'react';

function timeLeft(target: string, now: number) {
  const seconds = Math.max(0, Math.floor((new Date(target).getTime() - now) / 1000));
  return {
    days: Math.floor(seconds / 86400),
    hours: Math.floor((seconds % 86400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
  };
}

export function FlashSaleCountdown({ target, now }: { target: string; now: number }) {
  const t = useTranslations('catalog.flashSale.timer');
  const left = timeLeft(target, now);
  const units = (['days', 'hours', 'minutes', 'seconds'] as const).filter(
    (unit) => unit !== 'days' || left.days > 0,
  );

  return (
    <div role="timer" className="flex items-start gap-1.5">
      {units.map((unit, index) => (
        <Fragment key={unit}>
          {index > 0 ? (
            <span aria-hidden="true" className="pt-1 font-bold">
              :
            </span>
          ) : null}
          <span className="flex flex-col items-center">
            {/* The server renders its own second; the next tick corrects it. */}
            <span
              suppressHydrationWarning
              className="flex h-8 min-w-10 items-center justify-center rounded-md border border-border bg-background px-1 font-mono text-sm font-extrabold tabular-nums text-foreground"
            >
              {String(left[unit]).padStart(2, '0')}
            </span>
            <span className="text-[11px]">{t(unit)}</span>
          </span>
        </Fragment>
      ))}
    </div>
  );
}
