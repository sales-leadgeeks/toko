/**
 * What each staff role sees against what the API allows it: nothing visible that answers 403, and
 * nothing hidden that is allowed. `ROLE_PERMISSIONS` and `ACTIONS` are copied from the Go source
 * (`internal/rbac/roles.go`, `cmd/api/routes_admin.go`), so a change there has to be made here too.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiClient } = vi.hoisted(() => ({ apiClient: vi.fn() }));
vi.mock('@/lib/api/apiClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/apiClient')>()),
  apiClient,
}));
vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { session, signInAs } from '../utils/admin-auth';

import BrandsPage from '@/app/(admin)/admin/brands/page';
import CategoriesPage from '@/app/(admin)/admin/categories/page';
import CustomersPage from '@/app/(admin)/admin/customers/page';
import FlashSalesPage from '@/app/(admin)/admin/flash-sales/page';
import InventoryPage from '@/app/(admin)/admin/inventory/page';
import OrdersPage from '@/app/(admin)/admin/orders/page';
import AdminDashboard from '@/app/(admin)/admin/page';
import ProductsPage from '@/app/(admin)/admin/products/page';
import RefundsPage from '@/app/(admin)/admin/refunds/page';
import ReturnsPage from '@/app/(admin)/admin/returns/page';
import SettingsPage from '@/app/(admin)/admin/settings/page';
import StaffPage from '@/app/(admin)/admin/staff/page';
import SupportPage from '@/app/(admin)/admin/support/page';
import VouchersPage from '@/app/(admin)/admin/vouchers/page';
import { ADMIN_NAV_ITEMS, accessibleNavItems } from '@/components/admin/admin-nav';
import { getAdminAccess, requirementForPath } from '@/entities/admin/access';
import {
  ADMIN_PERMISSIONS,
  STAFF_ROLES,
  type AdminPermission,
  type StaffRole,
} from '@/entities/admin/types/staff';

const EVERYTHING = [...ADMIN_PERMISSIONS];

/** `rolePermissions` in internal/rbac/roles.go. */
const ROLE_PERMISSIONS: Record<StaffRole, AdminPermission[]> = {
  owner: EVERYTHING,
  admin: EVERYTHING,
  manager: EVERYTHING.filter((p) => p !== 'settings:write' && p !== 'staff:manage'),
  catalog: [
    'catalog:read',
    'catalog:write',
    'inventory:read',
    'inventory:write',
    'promotions:read',
  ],
  fulfillment: [
    'orders:read',
    'orders:write',
    'returns:read',
    'returns:write',
    'inventory:read',
    'customers:read',
  ],
  support: [
    'support:read',
    'support:write',
    'orders:read',
    'returns:read',
    'returns:write',
    'customers:read',
  ],
  analyst: ['analytics:read', 'orders:read', 'catalog:read', 'promotions:read', 'customers:read'],
};

/** Navigation each role gets, written out so a mistake in the shared helpers shows. */
const STORE_NAV = [
  '/admin',
  '/admin/analytics',
  '/admin/reports',
  '/admin/orders',
  '/admin/returns',
  '/admin/refunds',
  '/admin/support',
  '/admin/customers',
  '/admin/products',
  '/admin/inventory',
  '/admin/categories',
  '/admin/brands',
  '/admin/vouchers',
  '/admin/flash-sales',
  '/admin/staff',
  '/admin/settings',
];
const ROLE_NAV: Record<StaffRole, string[]> = {
  owner: STORE_NAV,
  admin: STORE_NAV,
  manager: STORE_NAV,
  catalog: [
    '/admin/products',
    '/admin/inventory',
    '/admin/categories',
    '/admin/brands',
    '/admin/vouchers',
    '/admin/flash-sales',
  ],
  fulfillment: ['/admin/orders', '/admin/returns', '/admin/customers', '/admin/inventory'],
  support: ['/admin/orders', '/admin/returns', '/admin/support', '/admin/customers'],
  analyst: [
    '/admin',
    '/admin/analytics',
    '/admin/reports',
    '/admin/orders',
    '/admin/customers',
    '/admin/products',
    '/admin/categories',
    '/admin/brands',
    '/admin/vouchers',
    '/admin/flash-sales',
  ],
};

interface ActionCase {
  /** What the control does, and the API route behind it. */
  route: string;
  /** Permissions `routes_admin.go` demands of that route. */
  needs: AdminPermission[];
  page: () => ReactElement;
  /** Permission of the page itself (`requirementForPath`). */
  path: string;
  /** Present once the page has loaded its data, whatever the role. */
  loaded: () => Promise<unknown>;
  /** The control, or `null`. */
  control: () => HTMLElement | null;
}

const button = (name: string | RegExp) => () => screen.queryByRole('button', { name });
const link = (name: string | RegExp) => () => screen.queryByRole('link', { name });
const text = (value: string | RegExp) => () => screen.findByText(value);
const row = (id: string) => () => screen.findByTestId(id);

const ACTIONS: ActionCase[] = [
  {
    route: 'POST /admin/vouchers',
    needs: ['promotions:write'],
    page: () => <VouchersPage />,
    path: '/admin/vouchers',
    loaded: row('admin-voucher-row'),
    control: button('Buat Voucher'),
  },
  {
    route: 'PUT /admin/vouchers/{code}',
    needs: ['promotions:write'],
    page: () => <VouchersPage />,
    path: '/admin/vouchers',
    loaded: row('admin-voucher-row'),
    control: button('Ubah HEMAT'),
  },
  {
    route: 'DELETE /admin/vouchers/{code}',
    needs: ['promotions:write'],
    page: () => <VouchersPage />,
    path: '/admin/vouchers',
    loaded: row('admin-voucher-row'),
    control: button('Hapus HEMAT'),
  },
  {
    route: 'POST /admin/flash-sales',
    needs: ['promotions:write'],
    page: () => <FlashSalesPage />,
    path: '/admin/flash-sales',
    loaded: row('admin-flash-sale-row'),
    control: link('Buat Flash Sale'),
  },
  {
    route: 'PATCH /admin/flash-sales/{id}',
    needs: ['promotions:write'],
    page: () => <FlashSalesPage />,
    path: '/admin/flash-sales',
    loaded: row('admin-flash-sale-row'),
    control: button('Ubah status Gajian'),
  },
  {
    route: 'GET /admin/orders/export',
    needs: ['orders:read', 'customers:read'],
    page: () => <OrdersPage />,
    path: '/admin/orders',
    loaded: () => screen.findAllByTestId('admin-order-row'),
    control: () => screen.queryByTestId('admin-orders-export'),
  },
  {
    route: 'PATCH /admin/orders/{id}/status',
    needs: ['orders:write'],
    page: () => <OrdersPage />,
    path: '/admin/orders',
    loaded: () => screen.findAllByTestId('admin-order-row'),
    control: () => screen.queryByRole('combobox', { name: 'Ubah status pesanan ORD-PAID' }),
  },
  {
    route: 'POST /admin/orders/{id}/shipment',
    needs: ['orders:write'],
    page: () => <OrdersPage />,
    path: '/admin/orders',
    loaded: () => screen.findAllByTestId('admin-order-row'),
    control: button('Buat pengiriman untuk ORD-PAID'),
  },
  {
    route: 'POST /admin/orders/{id}/confirm-payment',
    needs: ['refunds:write'],
    page: () => <OrdersPage />,
    path: '/admin/orders',
    loaded: () => screen.findAllByTestId('admin-order-row'),
    control: button('Konfirmasi pembayaran ORD-NEW'),
  },
  {
    route: 'POST /admin/payments/{id}/mark-refunded',
    needs: ['refunds:write'],
    page: () => <RefundsPage />,
    path: '/admin/refunds',
    loaded: row('admin-refund-row'),
    control: button('Tandai sudah dikembalikan'),
  },
  {
    route: 'PATCH /admin/returns/{returnId}',
    needs: ['returns:write'],
    page: () => <ReturnsPage />,
    path: '/admin/returns',
    loaded: () => screen.findAllByTestId('admin-return-row'),
    control: button('Barang sudah diterima'),
  },
  {
    route: 'POST /admin/returns/{returnId}/refund',
    needs: ['refunds:write'],
    page: () => <ReturnsPage />,
    path: '/admin/returns',
    loaded: () => screen.findAllByTestId('admin-return-row'),
    control: button('Kembalikan dana'),
  },
  {
    route: 'POST /admin/support/tickets/{ticketId}/messages',
    needs: ['support:write'],
    page: () => <SupportPage />,
    path: '/admin/support',
    loaded: row('admin-ticket'),
    control: button('Kirim balasan'),
  },
  {
    route: 'PATCH /admin/inventory/{variantId}',
    needs: ['inventory:write'],
    page: () => <InventoryPage />,
    path: '/admin/inventory',
    loaded: row('inventory-row'),
    control: () => screen.queryByRole('textbox', { name: 'Stok untuk Kaos (K-1)' }),
  },
  {
    route: 'GET /admin/settings (low-stock threshold)',
    needs: ['settings:read'],
    page: () => <InventoryPage />,
    path: '/admin/inventory',
    loaded: row('inventory-row'),
    control: () => screen.queryByLabelText('Batas bawaan'),
  },
  {
    route: 'PATCH /admin/settings (low-stock threshold)',
    needs: ['settings:write'],
    page: () => <InventoryPage />,
    path: '/admin/inventory',
    loaded: row('inventory-row'),
    control: button('Simpan batas'),
  },
  {
    route: 'PATCH /admin/settings',
    needs: ['settings:write'],
    page: () => <SettingsPage />,
    path: '/admin/settings',
    loaded: () => screen.findByLabelText('Nama toko'),
    control: button('Simpan pengaturan'),
  },
  {
    route: 'POST /admin/products',
    needs: ['catalog:write'],
    page: () => <ProductsPage />,
    path: '/admin/products',
    loaded: row('admin-product-row'),
    control: () => screen.queryByTestId('admin-product-new'),
  },
  {
    route: 'POST /admin/products/import',
    needs: ['catalog:write', 'inventory:write'],
    page: () => <ProductsPage />,
    path: '/admin/products',
    loaded: row('admin-product-row'),
    control: () => screen.queryByTestId('admin-products-import'),
  },
  {
    route: 'DELETE /admin/products/{id}',
    needs: ['catalog:write'],
    page: () => <ProductsPage />,
    path: '/admin/products',
    loaded: row('admin-product-row'),
    control: () => screen.queryByTestId('admin-product-delete'),
  },
  {
    route: 'PATCH /admin/products/{id}/stock',
    needs: ['inventory:write'],
    page: () => <ProductsPage />,
    path: '/admin/products',
    loaded: row('admin-product-row'),
    control: button('Perbarui stok Kaos'),
  },
  {
    route: 'GET /admin/products/export',
    needs: ['catalog:read'],
    page: () => <ProductsPage />,
    path: '/admin/products',
    loaded: row('admin-product-row'),
    control: () => screen.queryByTestId('admin-products-export'),
  },
  {
    route: 'POST /admin/categories',
    needs: ['catalog:write'],
    page: () => <CategoriesPage />,
    path: '/admin/categories',
    loaded: row('admin-taxonomy-card'),
    control: button('Tambah Kategori'),
  },
  {
    route: 'DELETE /admin/brands/{id}',
    needs: ['catalog:write'],
    page: () => <BrandsPage />,
    path: '/admin/brands',
    loaded: row('admin-taxonomy-card'),
    control: button('Hapus Atasan'),
  },
  {
    route: 'POST /admin/staff',
    needs: ['staff:manage'],
    page: () => <StaffPage />,
    path: '/admin/staff',
    loaded: row('staff-row'),
    control: button('Tambah staf'),
  },
  {
    route: 'GET /admin/orders (link from a customer)',
    needs: ['orders:read'],
    page: () => <CustomersPage />,
    path: '/admin/customers',
    loaded: row('admin-customer-row'),
    control: link('Lihat pesanan Budi'),
  },
  {
    route: 'GET /admin/orders (dashboard)',
    needs: ['orders:read'],
    page: () => <AdminDashboard />,
    path: '/admin',
    loaded: text('Produk Terlaris'),
    control: link('Lihat Semua Pesanan'),
  },
];

const NOW = '2026-10-12T10:00:00Z';
const order = (id: string, patch: object) => ({
  id,
  orderNumber: `ORD-${id}`,
  customerName: 'Budi',
  customerEmail: 'budi@example.com',
  currency: 'IDR',
  total: 1000,
  subtotal: 1000,
  discount: 0,
  tax: 0,
  shipping: 0,
  itemsCount: 1,
  createdAt: NOW,
  updatedAt: NOW,
  ...patch,
});

/** The permission each GET needs; anything else a page requests must be allowed for the role. */
function respond(path: string): { needs: AdminPermission[]; body: unknown } {
  const list = (needs: AdminPermission[], data: unknown[]) => ({
    needs,
    body: {
      data,
      pagination: { page: 1, perPage: 20, totalItems: data.length },
      meta: { total: 0 },
    },
  });
  const [route] = path.split('?');
  switch (route) {
    case '/admin/orders/stats':
      return { needs: ['orders:read'], body: { data: { totalOrders: 2 } } };
    case '/admin/orders':
      return list(
        ['orders:read'],
        [
          order('PAID', { status: 'PAID', paymentStatus: 'PAID' }),
          order('NEW', { status: 'PENDING_PAYMENT', paymentStatus: 'PENDING' }),
        ],
      );
    case '/admin/payments/refund-needed':
      return list(
        ['refunds:write'],
        [
          {
            id: 'p1',
            orderId: 'o1',
            provider: 'x',
            amount: 1,
            orderStatus: 'cancelled',
            paidAt: NOW,
          },
        ],
      );
    case '/admin/returns':
      return list(
        ['returns:read'],
        [
          {
            id: 'r1',
            orderId: 'PAID',
            status: 'APPROVED',
            reason: 'Rusak',
            createdAt: NOW,
            refund: null,
          },
        ],
      );
    case '/admin/support/tickets':
      return list(
        ['support:read'],
        [
          {
            id: 't1',
            subject: 'Halo',
            status: 'OPEN',
            priority: 'NORMAL',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      );
    case '/admin/support/tickets/t1/messages':
      return list(['support:read'], []);
    case '/admin/inventory':
      return list(
        ['inventory:read'],
        [
          {
            variantId: 'v1',
            productId: 'p1',
            sku: 'K-1',
            productTitle: 'Kaos',
            price: 1,
            stock: 3,
          },
        ],
      );
    case '/admin/settings':
      return { needs: ['settings:read'], body: { data: {} } };
    case '/admin/products':
      return list(
        ['catalog:read'],
        [
          {
            id: 'p1',
            title: 'Kaos',
            slug: 'kaos',
            price: 1,
            inStock: true,
            stock: 3,
            badges: [],
            variantCount: 1,
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      );
    case '/admin/categories':
    case '/admin/brands':
      return list(
        ['catalog:read'],
        [
          {
            id: 'c1',
            name: 'Atasan',
            slug: 'atasan',
            productCount: 1,
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      );
    case '/admin/vouchers/stats':
      return { needs: ['promotions:read'], body: { data: {} } };
    case '/admin/vouchers':
      return list(
        ['promotions:read'],
        [
          {
            id: 'v1',
            code: 'HEMAT',
            kind: 'percent',
            value: 0,
            percentBps: 1000,
            minSpend: 0,
            usedCount: 0,
            productIds: [],
            categoryIds: [],
            brandIds: [],
          },
        ],
      );
    case '/admin/flash-sales':
      return list(
        ['promotions:read'],
        [
          {
            id: 'f1',
            name: 'Gajian',
            slug: 'g',
            status: 'ACTIVE',
            startsAt: NOW,
            endsAt: NOW,
            items: [],
          },
        ],
      );
    case '/admin/staff':
      return list(
        ['staff:read'],
        [
          {
            userId: 'u9',
            name: 'Sari',
            email: 's@x.id',
            role: 'support',
            status: 'ACTIVE',
            createdAt: NOW,
          },
        ],
      );
    case '/admin/customers':
      return list(
        ['customers:read'],
        [{ id: 'c1', name: 'Budi', email: 'b@x.id', createdAt: NOW }],
      );
    case '/admin/analytics/overview':
      return { needs: ['analytics:read'], body: { data: { topProducts: [] } } };
    default:
      throw new Error(`unexpected request ${path}`);
  }
}

function renderPage(page: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
}

const holds = (role: StaffRole, needs: AdminPermission[]) =>
  needs.every((permission) => ROLE_PERMISSIONS[role].includes(permission));

describe('role permissions', () => {
  it.each(STAFF_ROLES)('the mock API grants %s what the backend grants', (role) => {
    signInAs(role);
    expect([...session.user.permissions!].sort()).toEqual([...ROLE_PERMISSIONS[role]].sort());
  });
});

describe('navigation', () => {
  it.each(STAFF_ROLES)('%s sees exactly the sections the API opens', (role) => {
    signInAs(role);
    const hrefs = accessibleNavItems(getAdminAccess(session.user)).map((item) => item.href);
    expect(hrefs).toEqual(ROLE_NAV[role]);
  });

  it('adds the platform sections for a platform admin of any role', () => {
    signInAs('support', { platformAdmin: true });
    const hrefs = accessibleNavItems(getAdminAccess(session.user)).map((item) => item.href);
    expect(hrefs).toEqual([...ROLE_NAV.support, '/admin/webhooks', '/admin/audit-logs']);
  });

  it.each([
    ['/admin/products/new', 'catalog:write'],
    ['/admin/products/import', 'catalog:write'],
    ['/admin/products/p1/edit', 'catalog:write'],
    ['/admin/flash-sales/new', 'promotions:write'],
    ['/admin/flash-sales/f1/edit', 'promotions:write'],
  ])('%s needs %s, so readers get no form they cannot send', (path, permission) => {
    expect(requirementForPath(path)).toBe(permission);
  });

  it('lists every section somewhere', () => {
    const listed = new Set([...STORE_NAV, '/admin/webhooks', '/admin/audit-logs']);
    expect(ADMIN_NAV_ITEMS.map((item) => item.href).filter((href) => !listed.has(href))).toEqual(
      [],
    );
  });
});

describe('action buttons', () => {
  /** Requests the signed-in role was not allowed to send. */
  let refused: string[] = [];

  beforeEach(() => {
    refused = [];
    apiClient.mockImplementation(async (path: string) => {
      const { needs, body } = respond(path);
      const permissions = session.user.permissions ?? [];
      if (!needs.every((permission) => permissions.includes(permission))) refused.push(path);
      return body;
    });
  });

  // One render per role and page; every control on that page is then compared.
  const pages = [...new Set(ACTIONS.map((action) => action.path))];
  const cases = STAFF_ROLES.flatMap((role) =>
    pages
      .filter((path) => {
        const requirement = requirementForPath(path) as AdminPermission;
        return ROLE_PERMISSIONS[role].includes(requirement);
      })
      .map((path) => [role, path] as const),
  );

  it.each(cases)('%s on %s', async (role, path) => {
    signInAs(role);
    const actions = ACTIONS.filter((action) => action.path === path);
    renderPage(actions[0].page());
    await actions[0].loaded();
    await waitFor(() => {
      for (const action of actions) {
        expect(
          { route: action.route, shown: action.control() !== null },
          `${role}: ${action.route}`,
        ).toEqual({ route: action.route, shown: holds(role, action.needs) });
      }
    });
    expect(refused).toEqual([]);
    // A link to a page the role cannot open is a dead end too.
    const dead = within(document.body)
      .queryAllByRole('link')
      .map((anchor) => (anchor.getAttribute('href') ?? '').split('?')[0])
      .filter((href) => href.startsWith('/admin'))
      .filter((href) => !getAdminAccess(session.user).can(requirementForPath(href)));
    expect(dead).toEqual([]);
    cleanup();
  });
});
