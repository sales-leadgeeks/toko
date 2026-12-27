import Link from 'next/link';
import * as React from 'react';
import type { ComponentProps, ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  cta?: {
    label: string;
    href: ComponentProps<typeof Link>['href'];
  };
  className?: string;
  /** 1 when this is the whole page, so the page still has a main heading. */
  headingLevel?: 1 | 2;
}

export function EmptyState({
  icon,
  title,
  description,
  cta,
  className,
  headingLevel = 2,
}: EmptyStateProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <React.Fragment>
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-muted-foreground/30 bg-muted/10 px-6 py-16 text-center',
          className,
        )}
      >
        {icon ? (
          <div className="text-muted-foreground [&>svg]:h-12 [&>svg]:w-12">{icon}</div>
        ) : null}
        <div className="space-y-2">
          <Heading className="text-xl font-semibold text-foreground">{title}</Heading>
          {description ? (
            <p className="mx-auto max-w-md text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {cta ? (
          <Button asChild>
            <Link href={cta.href}>{cta.label}</Link>
          </Button>
        ) : null}
      </div>
    </React.Fragment>
  );
}
