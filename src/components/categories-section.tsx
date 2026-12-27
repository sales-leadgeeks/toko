'use client';

import {
  BookOpen,
  Car,
  Dumbbell,
  Flower2,
  Gamepad2,
  Heart,
  Home,
  Laptop,
  Music,
  Package,
  Paperclip,
  PawPrint,
  Pill,
  Shirt,
  Smartphone,
  UtensilsCrossed,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useCategories } from '@/entities/catalog/hooks';
import { cn } from '@/lib/utils';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';

export function CategoriesSection() {
  const t = useTranslations('common.landing.categories');
  const { data: categories, isLoading } = useCategories();

  if (isLoading) {
    return <CategoriesSkeleton />;
  }

  if (!categories || categories.length === 0) {
    return null;
  }

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">{t('title')}</h2>
        <p className="text-sm text-muted-foreground">{t('description')}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
        {categories.map((category) => {
          const Icon = getCategoryIcon(category.slug);
          return (
            <Link
              key={category.id}
              href={`/products?category=${encodeURIComponent(category.slug)}`}
              className={cn(
                'group flex items-center gap-3 rounded-2xl border bg-card p-3 transition-all sm:block sm:p-6 sm:text-center',
                'hover:border-primary hover:shadow-lg',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 transition-colors group-hover:bg-primary/20 sm:mx-auto sm:mb-2 sm:h-12 sm:w-12">
                <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
              </div>
              <h3 className="min-w-0 break-words text-sm font-semibold text-foreground sm:text-base">
                {category.name}
              </h3>
              {category.description && (
                <p className="mt-2 hidden text-xs text-muted-foreground sm:line-clamp-2">
                  {category.description}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function CategoriesSkeleton() {
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <BaseSkeleton className="h-8 w-48" />
        <BaseSkeleton className="h-4 w-96" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 rounded-2xl border bg-card p-3 sm:block sm:space-y-3 sm:p-6"
          >
            <BaseSkeleton className="h-10 w-10 rounded-full sm:mx-auto sm:h-12 sm:w-12" />
            <BaseSkeleton className="h-5 w-20 sm:mx-auto" />
          </div>
        ))}
      </div>
    </section>
  );
}

function getCategoryIcon(slug: string): LucideIcon {
  const icons: Record<string, LucideIcon> = {
    electronics: Laptop,
    clothing: Shirt,
    books: BookOpen,
    home: Home,
    sports: Dumbbell,
    toys: Gamepad2,
    beauty: Heart,
    food: UtensilsCrossed,
    jewelry: Smartphone,
    automotive: Car,
    music: Music,
    games: Gamepad2,
    office: Paperclip,
    pets: PawPrint,
    garden: Flower2,
    health: Pill,
  };

  return icons[slug.toLowerCase()] ?? Package;
}
