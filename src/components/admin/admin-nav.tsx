/**
 * Admin sidebar navigation. Items the signed-in user lacks the permission for
 * (see `requirementForPath`) are hidden; `AdminRouteGate` blocks the pages.
 *
 * Route hrefs are plain strings cast through `Route` because Next's typed routes
 * only resolve after a build; the paths correspond to real pages under
 * `src/app/(admin)/admin`.
 */
'use client';

import {
  Banknote,
  BarChart3,
  Boxes,
  ClipboardList,
  FileBarChart,
  FolderTree,
  Contact,
  MessageCircle,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingCart,
  RotateCcw,
  Tag,
  Ticket,
  UserCog,
  Webhook,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type ComponentType } from 'react';

import { requirementForPath, type AdminAccess } from '@/entities/admin/access';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAppPathname } from '@/i18n/use-app-pathname';
import { cn } from '@/lib/utils';

type NavLabelKey =
  | 'dashboard'
  | 'products'
  | 'inventory'
  | 'customers'
  | 'categories'
  | 'brands'
  | 'orders'
  | 'vouchers'
  | 'flashSales'
  | 'returns'
  | 'refunds'
  | 'support'
  | 'analytics'
  | 'reports'
  | 'webhooks'
  | 'auditLogs'
  | 'settings'
  | 'staff';

type NavGroupKey = 'overview' | 'sales' | 'catalog' | 'promotions' | 'store' | 'platform';

interface NavItem {
  href: string;
  /** Key under `admin.nav.items`. */
  labelKey: NavLabelKey;
  /** Heading the item sits under (`admin.nav.groups`). */
  group: NavGroupKey;
  icon: ComponentType<{ className?: string }>;
  /** When true the link is active only on an exact path match. */
  exact?: boolean;
}

/** Items that need attention, by nav label; shown as a count next to the link. */
export type AdminNavBadges = Partial<Record<NavLabelKey, { count: number; label: string }>>;

/**
 * Sidebar order. The first item a role may open is also where the dashboard
 * sends staff who cannot see it, so daily work (orders) comes first.
 */
const NAV_ITEMS: NavItem[] = [
  {
    href: '/admin',
    labelKey: 'dashboard',
    group: 'overview',
    icon: LayoutDashboard,
    exact: true,
  },
  { href: '/admin/analytics', labelKey: 'analytics', group: 'overview', icon: BarChart3 },
  { href: '/admin/reports', labelKey: 'reports', group: 'overview', icon: FileBarChart },
  { href: '/admin/orders', labelKey: 'orders', group: 'sales', icon: ShoppingCart },
  { href: '/admin/returns', labelKey: 'returns', group: 'sales', icon: RotateCcw },
  { href: '/admin/refunds', labelKey: 'refunds', group: 'sales', icon: Banknote },
  { href: '/admin/support', labelKey: 'support', group: 'sales', icon: MessageCircle },
  { href: '/admin/customers', labelKey: 'customers', group: 'sales', icon: Contact },
  { href: '/admin/products', labelKey: 'products', group: 'catalog', icon: Package },
  { href: '/admin/inventory', labelKey: 'inventory', group: 'catalog', icon: Boxes },
  { href: '/admin/categories', labelKey: 'categories', group: 'catalog', icon: FolderTree },
  { href: '/admin/brands', labelKey: 'brands', group: 'catalog', icon: Tag },
  { href: '/admin/vouchers', labelKey: 'vouchers', group: 'promotions', icon: Ticket },
  { href: '/admin/flash-sales', labelKey: 'flashSales', group: 'promotions', icon: Zap },
  { href: '/admin/staff', labelKey: 'staff', group: 'store', icon: UserCog },
  { href: '/admin/settings', labelKey: 'settings', group: 'store', icon: Settings },
  { href: '/admin/webhooks', labelKey: 'webhooks', group: 'platform', icon: Webhook },
  { href: '/admin/audit-logs', labelKey: 'auditLogs', group: 'platform', icon: ClipboardList },
];

/** Nav items `access` may open, in sidebar order. */
export function accessibleNavItems(access: AdminAccess): NavItem[] {
  return NAV_ITEMS.filter((item) => access.can(requirementForPath(item.href)));
}

export function AdminNav({
  onNavigate,
  badges = {},
}: {
  onNavigate?: () => void;
  badges?: AdminNavBadges;
}) {
  const t = useTranslations('admin.nav');
  const pathname = useAppPathname();
  const access = useAdminAccess();
  const idPrefix = useId();
  const items = accessibleNavItems(access);
  const groups = [...new Set(items.map((item) => item.group))];

  return (
    <nav aria-label={t('label')} className="flex flex-col gap-4 p-3">
      {groups.map((group) => (
        <div key={group} role="group" aria-labelledby={`${idPrefix}-${group}`}>
          <p
            id={`${idPrefix}-${group}`}
            className="px-3 pb-1 text-xs font-medium text-muted-foreground"
          >
            {t(`groups.${group}`)}
          </p>
          <div className="flex flex-col gap-0.5">
            {items
              .filter((item) => item.group === group)
              .map(({ href, labelKey, icon: Icon, exact }) => {
                const active = exact
                  ? pathname === href
                  : pathname === href || pathname.startsWith(`${href}/`);
                const badge = badges[labelKey];
                return (
                  <Link
                    key={href}
                    href={href as Parameters<typeof Link>[0]['href']}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t(`items.${labelKey}`)}</span>
                    {badge && badge.count > 0 ? (
                      <span
                        className="ml-auto min-w-5 rounded-full bg-warning-soft px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-warning"
                        data-testid={`admin-nav-badge-${labelKey}`}
                      >
                        <span aria-hidden="true">{badge.count > 99 ? '99+' : badge.count}</span>
                        <span className="sr-only">{badge.label}</span>
                      </span>
                    ) : null}
                  </Link>
                );
              })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export { NAV_ITEMS as ADMIN_NAV_ITEMS };
export type { NavItem as AdminNavItem };
