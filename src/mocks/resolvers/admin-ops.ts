/**
 * Admin operations of the mock API besides catalog, orders, reports and staff: taxonomy writes,
 * vouchers, flash sales, returns, support, customers, webhooks, dead letters and the audit log.
 * Status codes, error codes and shapes follow the Go handlers; state is kept per mock session.
 */
import { stableUuid } from '../factories/product';
import { brands, categories, products } from '../fixtures';

import { sessionValue, type AdminStore } from './session';
import type { MockRequest, MockResult } from './types';

import type {
  AdminFlashSale,
  AdminReturn,
  AdminVoucher,
  AdminWebhookDelivery,
  AdminWebhookEndpoint,
  AuditLog,
  DeadLetterEntry,
  SupportMessage,
  SupportTicket,
} from '@/entities/admin/types';

const FIXTURE_TIME = '2026-10-01T03:00:00Z';
const FAR_FUTURE = '2036-01-01T00:00:00Z';

function fail(status: number, code: string, message: string, details?: object): MockResult {
  return { status, error: { code, message, ...(details ? { details } : {}) } };
}
const notFound = (what: string) => fail(404, 'NOT_FOUND', `${what} not found`);
const badRequest = (message: string, details?: object) =>
  fail(400, 'BAD_REQUEST', message, details);

export function paginate<T>(rows: T[], searchParams: URLSearchParams) {
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const perPage = Math.max(1, parseInt(searchParams.get('limit') || '20', 10));
  const start = (page - 1) * perPage;
  return {
    data: rows.slice(start, start + perPage),
    pagination: { page, perPage, totalItems: rows.length },
  };
}

/** `limit`/`offset` lists; Go encodes an empty page as `null`. */
function window<T>(rows: T[], searchParams: URLSearchParams) {
  const limit = Math.max(1, parseInt(searchParams.get('limit') || '50', 10));
  const offset = Math.max(0, parseInt(searchParams.get('offset') || '0', 10));
  const data = rows.slice(offset, offset + limit);
  return { data: data.length > 0 ? data : null, total: rows.length };
}

const now = () => new Date().toISOString();
let counter = 0;
const newId = (kind: string) => stableUuid(`${kind}:${Date.now()}:${(counter += 1)}`);

interface TaxonomyEntry {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  updatedAt: string;
}

export function resolveTaxonomy(
  kind: 'categories' | 'brands',
  admin: AdminStore,
  req: MockRequest,
  parts: string[],
): MockResult | undefined {
  const entries = sessionValue<TaxonomyEntry[]>(`admin-${kind}`, req.sessionId, () =>
    (kind === 'categories' ? categories : brands).map(({ id, name, slug }) => ({
      id,
      name,
      slug,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })),
  );
  const key = kind === 'categories' ? 'categoryId' : 'brandId';
  const what = kind === 'categories' ? 'category' : 'brand';
  const view = (entry: TaxonomyEntry) => ({
    ...entry,
    ...(kind === 'categories' ? { parentId: null } : {}),
    productCount: admin.products.filter((product) => product[key] === entry.id).length,
  });
  const clash = (input: { name?: string; slug?: string }, id?: string) =>
    entries.some(
      (entry) => entry.id !== id && (entry.name === input.name || entry.slug === input.slug),
    );
  const { method, body } = req;

  if (parts.length === 1) {
    if (method === 'GET') {
      return { data: [...entries].sort((a, b) => a.name.localeCompare(b.name)).map(view) };
    }
    if (method !== 'POST') return undefined;
    if (!body?.name?.trim()) return badRequest('name is required');
    if (clash(body)) return fail(409, 'CONFLICT', `${what} name or slug already exists`);
    const entry = {
      id: newId(what),
      name: body.name,
      slug: body.slug,
      createdAt: now(),
      updatedAt: now(),
    };
    entries.push(entry);
    return { status: 201, data: view(entry) };
  }
  const entry = entries.find((candidate) => candidate.id === parts[1]);
  if (!entry) return notFound(what);
  if (method === 'PATCH') {
    if (clash(body ?? {}, entry.id)) {
      return fail(409, 'CONFLICT', `${what} name or slug already exists`);
    }
    Object.assign(entry, { name: body?.name ?? entry.name, slug: body?.slug ?? entry.slug });
    entry.updatedAt = now();
    return { data: view(entry) };
  }
  if (method === 'DELETE') {
    entries.splice(entries.indexOf(entry), 1);
    for (const product of admin.products) if (product[key] === entry.id) product[key] = null;
    return { status: 204 };
  }
  return undefined;
}

function voucher(patch: Partial<AdminVoucher> & { code: string }): AdminVoucher {
  return {
    id: stableUuid(`voucher:${patch.code}`),
    kind: 'percent',
    value: 0,
    percentBps: null,
    minSpend: 0,
    usageLimit: null,
    usedCount: 0,
    perUserLimit: null,
    validFrom: null,
    validTo: null,
    combinable: false,
    priority: 100,
    productIds: [],
    categoryIds: [],
    brandIds: [],
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
    ...patch,
  };
}

function resolveVouchers(req: MockRequest, parts: string[]): MockResult | undefined {
  const { method, body, searchParams } = req;
  const vouchers = sessionValue<AdminVoucher[]>('admin-vouchers', req.sessionId, () => [
    voucher({
      code: 'WELCOME10',
      percentBps: 1000,
      minSpend: 100_000,
      usageLimit: 100,
      usedCount: 25,
    }),
    voucher({
      code: 'SAVE50K',
      kind: 'fixed_amount',
      value: 50_000,
      categoryIds: [categories[0].id],
    }),
    voucher({ code: 'LAMA', percentBps: 500, validTo: '2026-01-01T00:00:00Z' }),
  ]);
  if (parts.length === 2 && parts[1] === 'stats' && method === 'GET') {
    const time = Date.now();
    return {
      data: {
        totalVouchers: vouchers.length,
        activeVouchers: vouchers.filter(
          (v) =>
            (!v.validFrom || Date.parse(v.validFrom) <= time) &&
            (!v.validTo || Date.parse(v.validTo) >= time) &&
            (v.usageLimit == null || v.usedCount < v.usageLimit),
        ).length,
        totalUsage: vouchers.reduce((sum, v) => sum + v.usedCount, 0),
      },
    };
  }
  const fields = () => ({
    kind: body?.kind ?? 'fixed_amount',
    value: body?.value ?? 0,
    percentBps: body?.percentBps ?? null,
    minSpend: body?.minSpend ?? 0,
    usageLimit: body?.usageLimit ?? null,
    perUserLimit: body?.perUserLimit ?? null,
    validFrom: body?.validFrom ?? null,
    validTo: body?.validTo ?? null,
    combinable: body?.combinable ?? false,
    priority: body?.priority ?? 100,
    productIds: body?.productIds ?? [],
    categoryIds: body?.categoryIds ?? [],
    brandIds: body?.brandIds ?? [],
  });
  if (parts.length === 1) {
    if (method === 'GET') {
      const search = (searchParams.get('search') ?? '').toLowerCase();
      return paginate(
        vouchers.filter((v) => v.code.toLowerCase().includes(search)),
        searchParams,
      );
    }
    if (method !== 'POST') return undefined;
    if (!body?.code?.trim()) return badRequest('code is required');
    if (vouchers.some((v) => v.code === body.code)) {
      return fail(409, 'CONFLICT', 'voucher code already exists');
    }
    const created = voucher({
      code: body.code.trim(),
      ...fields(),
      createdAt: now(),
      updatedAt: now(),
    });
    vouchers.unshift(created);
    return { status: 201, data: { code: created.code } };
  }
  const code = decodeURIComponent(parts[1]);
  const existing = vouchers.find((v) => v.code === code);
  if (!existing) return notFound('voucher');
  if (method === 'PUT') {
    // A full replace, like the API: what the request leaves out is reset.
    if (!body?.code?.trim()) return badRequest('code is required');
    Object.assign(existing, fields(), { updatedAt: now() });
    return { data: { code } };
  }
  if (method === 'DELETE') {
    vouchers.splice(vouchers.indexOf(existing), 1);
    return { status: 204 };
  }
  return undefined;
}

function resolveFlashSales(
  admin: AdminStore,
  req: MockRequest,
  parts: string[],
): MockResult | undefined {
  const { method, body, searchParams } = req;
  type ItemInput = {
    id?: string;
    productId: string;
    salePrice: number;
    stockLimit?: number | null;
  };
  const buildItem = (input: ItemInput, soldCount = 0): AdminFlashSale['items'][number] => {
    const product = admin.products.find((candidate) => candidate.id === input.productId);
    const price = product?.price ?? 0;
    return {
      id: input.id ?? newId('flash-item'),
      productId: input.productId,
      title: product?.title ?? '',
      slug: product?.slug ?? '',
      originalPrice: price,
      salePrice: input.salePrice,
      discountBps: price > 0 ? Math.floor(((price - input.salePrice) * 10_000) / price) : 0,
      stock: input.stockLimit ?? product?.stock ?? 0,
      stockLimit: input.stockLimit ?? null,
      soldCount,
      thumbnail: product?.thumbnail ?? null,
    };
  };
  const sales = sessionValue<AdminFlashSale[]>('admin-flash-sales', req.sessionId, () => [
    {
      id: stableUuid('flash-sale:gajian'),
      name: 'Gajian Hemat',
      slug: 'gajian-hemat',
      status: 'ACTIVE',
      startsAt: FIXTURE_TIME,
      endsAt: FAR_FUTURE,
      items: [
        buildItem(
          {
            id: stableUuid('flash-sale:gajian:1'),
            productId: products[0].id,
            salePrice: Math.round(products[0].price * 0.8),
            stockLimit: 20,
          },
          3,
        ),
      ],
      createdAt: FIXTURE_TIME,
      updatedAt: FIXTURE_TIME,
    },
  ]);
  const refuse = (next: AdminFlashSale, items?: ItemInput[]): MockResult | null => {
    if (!next.name.trim() || !next.slug.trim()) return badRequest('name and slug are required');
    if (!(Date.parse(next.endsAt) > Date.parse(next.startsAt))) {
      return badRequest('startsAt and endsAt must define a valid range', { field: 'endsAt' });
    }
    if (items && items.length === 0) return badRequest('at least one item is required');
    for (const item of items ?? []) {
      const product = admin.products.find((candidate) => candidate.id === item.productId);
      if (!product) return badRequest('item productId is invalid', { field: 'productId' });
      if (item.salePrice >= product.price) {
        return badRequest('salePrice must be lower than the product price', { field: 'salePrice' });
      }
    }
    if (sales.some((sale) => sale.id !== next.id && sale.slug === next.slug)) {
      return fail(409, 'CONFLICT', 'campaign slug already exists');
    }
    return null;
  };

  if (parts.length === 1) {
    if (method === 'GET') return paginate(sales, searchParams);
    if (method !== 'POST') return undefined;
    const created: AdminFlashSale = {
      id: newId('flash-sale'),
      name: body?.name ?? '',
      slug: body?.slug ?? '',
      status: body?.status || 'DRAFT',
      startsAt: body?.startsAt ?? '',
      endsAt: body?.endsAt ?? '',
      items: [],
      createdAt: now(),
      updatedAt: now(),
    };
    const refused = refuse(created, body?.items ?? []);
    if (refused) return refused;
    created.items = (body.items as ItemInput[]).map((item) => buildItem(item));
    sales.unshift(created);
    return { status: 201, data: { id: created.id } };
  }
  const sale = sales.find((candidate) => candidate.id === parts[1]);
  if (!sale) return notFound('campaign');
  if (method === 'GET') return { data: sale };
  if (method === 'PATCH') {
    const { items, ...fields } = (body ?? {}) as Partial<AdminFlashSale> & { items?: ItemInput[] };
    const next: AdminFlashSale = { ...sale, ...fields, items: sale.items, updatedAt: now() };
    const refused = refuse(next, items);
    if (refused) return refused;
    if (['SCHEDULED', 'ACTIVE'].includes(next.status) && Date.parse(next.endsAt) <= Date.now()) {
      return badRequest('endsAt must be in the future for a scheduled or active campaign', {
        field: 'endsAt',
      });
    }
    if (items) {
      const kept = new Set(items.map((item) => item.id));
      if (sale.items.some((item) => item.soldCount > 0 && !kept.has(item.id))) {
        return fail(409, 'CONFLICT', 'item has sales and cannot be removed');
      }
      next.items = items.map((item) =>
        buildItem(item, sale.items.find((old) => old.id === item.id)?.soldCount),
      );
    }
    Object.assign(sale, next);
    return { data: sale };
  }
  return undefined;
}

/** Fixture orders by status, so returns and tickets point at orders that exist. */
const orderIn = (admin: AdminStore, status: string) =>
  (admin.orders.find((order) => order.status === status) ?? admin.orders[0]).id;

function resolveReturns(
  admin: AdminStore,
  req: MockRequest,
  parts: string[],
): MockResult | undefined {
  const returns = sessionValue<AdminReturn[]>('admin-returns', req.sessionId, () => [
    {
      id: stableUuid('return:1'),
      orderId: orderIn(admin, 'DELIVERED'),
      userId: stableUuid('user:1'),
      status: 'REQUESTED',
      reason: 'Produk tidak sesuai',
      notes: 'Warnanya berbeda dari foto.',
      createdAt: FIXTURE_TIME,
      updatedAt: FIXTURE_TIME,
      refund: null,
    },
  ]);
  if (parts.length === 1 && req.method === 'GET') return { data: returns };
  const item = returns.find((candidate) => candidate.id === parts[1]);
  if (!item) return notFound('return');
  if (parts.length === 2 && req.method === 'PATCH') {
    const status = String(req.body?.status ?? '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'RECEIVED', 'CANCELLED'].includes(status)) {
      return badRequest('unsupported return status');
    }
    if (item.status === 'REFUNDED') {
      return fail(409, 'REFUND_ALREADY_ISSUED', 'this return has been refunded');
    }
    item.status = status as AdminReturn['status'];
    item.updatedAt = now();
    return { data: { id: item.id, status: item.status, updatedAt: item.updatedAt } };
  }
  if (parts.length === 3 && parts[2] === 'refund' && req.method === 'POST') {
    if (item.status === 'REFUNDED') {
      return fail(409, 'REFUND_ALREADY_ISSUED', 'this return has already been refunded');
    }
    if (item.status !== 'APPROVED' && item.status !== 'RECEIVED') {
      return fail(409, 'REFUND_NOT_ALLOWED', 'return must be approved or received');
    }
    const total = admin.orders.find((order) => order.id === item.orderId)?.total ?? 0;
    const amount = req.body?.amount ?? total;
    if (amount > total) {
      return fail(409, 'REFUND_EXCEEDS_REFUNDABLE', 'refund amount exceeds the refundable amount', {
        requested: amount,
        refundable: total,
      });
    }
    item.status = 'REFUNDED';
    item.updatedAt = now();
    item.refund = {
      id: newId('refund'),
      status: 'SUCCEEDED',
      amount,
      providerRef: 'mock-refund',
      settled: true,
      createdAt: now(),
      providerStatus: 'SUCCEEDED',
      attempt: 0,
    };
    return { data: { id: item.refund.id, returnId: item.id, amount, status: 'SUCCEEDED' } };
  }
  return undefined;
}

type MockTicket = SupportTicket & { messages: SupportMessage[] };

function resolveSupport(
  admin: AdminStore,
  req: MockRequest,
  parts: string[],
): MockResult | undefined {
  const tickets = sessionValue<MockTicket[]>('admin-tickets', req.sessionId, () => {
    const id = stableUuid('ticket:1');
    return [
      {
        id,
        subject: 'Pesanan belum sampai',
        status: 'OPEN',
        priority: 'NORMAL',
        orderId: orderIn(admin, 'SHIPPED'),
        createdAt: FIXTURE_TIME,
        updatedAt: FIXTURE_TIME,
        messages: [
          {
            id: stableUuid('ticket:1:message:1'),
            ticketId: id,
            authorId: stableUuid('user:1'),
            authorType: 'customer',
            message: 'Boleh dibantu cek status pesanan saya?',
            createdAt: FIXTURE_TIME,
          },
        ],
      },
    ];
  });
  if (parts[1] !== 'tickets') return undefined;
  if (parts.length === 2 && req.method === 'GET') {
    return {
      data: [...tickets]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(({ messages: _messages, ...ticket }) => ticket),
    };
  }
  const ticket = tickets.find((candidate) => candidate.id === parts[2]);
  if (!ticket) return notFound('ticket');
  if (parts.length === 3 && req.method === 'PATCH') {
    const status = String(req.body?.status ?? '').toUpperCase();
    if (!['OPEN', 'PENDING_CUSTOMER', 'PENDING_AGENT', 'RESOLVED', 'CLOSED'].includes(status)) {
      return badRequest('unsupported ticket status');
    }
    ticket.status = status as SupportTicket['status'];
    ticket.updatedAt = now();
    return { data: { id: ticket.id, status } };
  }
  if (parts.length === 4 && parts[3] === 'messages') {
    if (req.method === 'GET') return { data: ticket.messages };
    if (req.method !== 'POST') return undefined;
    const message = String(req.body?.message ?? '').trim();
    if (!message) return badRequest('message is required');
    const entry: SupportMessage = {
      id: newId('message'),
      ticketId: ticket.id,
      authorId: 'staff',
      authorType: 'agent',
      message,
      createdAt: now(),
    };
    ticket.messages.push(entry);
    ticket.status = 'PENDING_CUSTOMER';
    ticket.updatedAt = now();
    return { status: 201, data: { id: entry.id, ticketId: ticket.id, message } };
  }
  return undefined;
}

function resolveCustomers(admin: AdminStore): MockResult {
  const seen = new Map<string, object>();
  for (const order of admin.orders) {
    if (!order.userId || seen.has(order.userId)) continue;
    seen.set(order.userId, {
      id: order.userId,
      name: order.customerName,
      email: order.customerEmail,
      createdAt: FIXTURE_TIME,
    });
  }
  return { data: [...seen.values()] };
}

function resolveSubscribers(searchParams: URLSearchParams): MockResult {
  const rows = ['langganan@example.com', 'promo@example.com'].map((email, index) => ({
    id: stableUuid(`subscriber:${email}`),
    email,
    status: index === 0 ? 'SUBSCRIBED' : 'UNSUBSCRIBED',
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
  }));
  const { data, total } = window(rows, searchParams);
  return { data, meta: { total } };
}

function webhookState(sessionId: string) {
  return sessionValue('admin-webhooks', sessionId, () => {
    const endpoint: AdminWebhookEndpoint = {
      id: stableUuid('webhook:1'),
      name: 'Gudang',
      url: 'https://gudang.example.com/hooks',
      secret: 'mock-webhook-secret',
      active: true,
      topics: ['order.paid'],
      created_at: FIXTURE_TIME,
      updated_at: FIXTURE_TIME,
    };
    const delivery = (index: number, patch: Partial<AdminWebhookDelivery>) => ({
      id: stableUuid(`delivery:${index}`),
      endpoint_id: endpoint.id,
      event_id: stableUuid(`event:${index}`),
      status: 'DELIVERED',
      attempt: 1,
      max_attempt: 6,
      next_attempt_at: null,
      last_error: null,
      response_status: 200,
      response_body: null,
      created_at: FIXTURE_TIME,
      updated_at: FIXTURE_TIME,
      ...patch,
    });
    const deadLetters: DeadLetterEntry[] = [
      {
        id: stableUuid('dead-letter:1'),
        kind: 'email-delivery',
        idempotencyKey: 'mock-email-1',
        attempts: 5,
        lastError: 'smtp: connection refused',
        createdAt: FIXTURE_TIME,
      },
    ];
    return {
      endpoints: [endpoint],
      deliveries: [
        delivery(1, {}),
        delivery(2, {
          status: 'DLQ',
          attempt: 6,
          response_status: 500,
          last_error: 'unexpected status 500',
        }),
      ] as AdminWebhookDelivery[],
      deadLetters,
    };
  });
}

function resolveWebhooks(req: MockRequest, parts: string[]): MockResult | undefined {
  const { method, body, searchParams } = req;
  const state = webhookState(req.sessionId);
  if (parts[0] === 'webhooks') {
    if (parts.length === 1 && method === 'GET') return { data: state.endpoints };
    if (method === 'POST' || method === 'PUT') {
      if (!body?.name?.trim() || !body?.url?.trim() || !body?.secret?.trim()) {
        return badRequest('name, url and secret are required');
      }
    }
    const fields = {
      name: body?.name,
      url: body?.url,
      secret: body?.secret,
      active: body?.active ?? true,
      topics: body?.topics ?? [],
      updated_at: now(),
    };
    if (parts.length === 1 && method === 'POST') {
      const created = { id: newId('webhook'), ...fields, created_at: now() };
      state.endpoints.unshift(created);
      return { status: 201, ...created };
    }
    const endpoint = state.endpoints.find((candidate) => candidate.id === parts[1]);
    if (!endpoint) return notFound('webhook endpoint');
    if (method === 'PUT') return { ...Object.assign(endpoint, fields) };
    if (method === 'DELETE') {
      state.endpoints = state.endpoints.filter((candidate) => candidate !== endpoint);
      return { status: 204 };
    }
    return undefined;
  }
  if (parts[0] === 'webhook-deliveries') {
    if (parts.length === 1 && method === 'GET') {
      const status = searchParams.get('status');
      if (status && !['PENDING', 'DELIVERING', 'DELIVERED', 'FAILED', 'DLQ'].includes(status)) {
        return fail(500, 'INTERNAL', 'invalid input value for enum delivery_status');
      }
      const endpointId = searchParams.get('endpointId');
      const rows = state.deliveries.filter(
        (row) =>
          (!status || row.status === status) && (!endpointId || row.endpoint_id === endpointId),
      );
      return window(rows, searchParams);
    }
    const delivery = state.deliveries.find((candidate) => candidate.id === parts[1]);
    if (!delivery) return notFound('delivery');
    if (parts[2] === 'replay' && method === 'POST') {
      Object.assign(delivery, { status: 'PENDING', attempt: 0, updated_at: now() });
      return delivery as unknown as MockResult;
    }
    return undefined;
  }
  if (parts.join('/') === 'queue/dlq' && method === 'GET') {
    return window(state.deadLetters, searchParams);
  }
  if (parts.join('/') === 'queue/dlq/replay' && method === 'POST') {
    const ids: string[] = body?.ids ?? [];
    if (ids.length === 0) return badRequest('ids or kind required');
    const replayed = ids.filter((id) => state.deadLetters.some((entry) => entry.id === id));
    state.deadLetters = state.deadLetters.filter((entry) => !replayed.includes(entry.id));
    const missing = ids.filter((id) => !replayed.includes(id));
    return {
      replayed,
      ...(missing.length > 0
        ? { failed: Object.fromEntries(missing.map((id) => [id, 'no rows in result set'])) }
        : {}),
    };
  }
  return undefined;
}

const AUDIT_FIXTURES: AuditLog[] = Array.from({ length: 30 }, (_, index) => {
  const method = ['GET', 'PATCH', 'POST'][index % 3];
  const path = ['/api/v1/products', '/api/v1/admin/orders/', '/api/v1/admin/vouchers'][index % 3];
  const full = path.endsWith('/') ? `${path}${stableUuid(`audit:${index}`)}/status` : path;
  return {
    id: stableUuid(`audit-log:${index}`),
    actorKind: index % 3 === 0 ? 'anonymous' : 'user',
    userId: index % 3 === 0 ? null : stableUuid('user:staff'),
    action: `${method} ${full}`,
    resourceType: index % 3 === 0 ? 'products' : 'admin',
    resourceId: null,
    method,
    path: full,
    route: full,
    status: index % 7 === 0 ? 409 : 200,
    ipAddress: '203.0.113.7',
    userAgent: 'Mozilla/5.0',
    requestId: null,
    metadata: null,
    createdAt: new Date(Date.parse(FIXTURE_TIME) - index * 3_600_000).toISOString(),
  };
});

function resolveAuditLogs(searchParams: URLSearchParams): MockResult {
  const action = searchParams.get('action');
  // ILIKE '%action%': `%` inside the value is a wildcard too.
  const pattern = action
    ? new RegExp(
        action
          .split('%')
          .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
          .join('.*'),
        'i',
      )
    : null;
  const start = Date.parse(searchParams.get('startDate') ?? '');
  const end = Date.parse(searchParams.get('endDate') ?? '');
  const userId = searchParams.get('userId');
  return paginate(
    AUDIT_FIXTURES.filter((log) => {
      const at = Date.parse(log.createdAt);
      return (
        (!pattern || pattern.test(log.action)) &&
        (!userId || log.userId === userId) &&
        !(at < start) &&
        !(at > end)
      );
    }),
    searchParams,
  );
}

/** Dispatches the areas of this file; `undefined` for anything else. */
export function resolveAdminOps(
  admin: AdminStore,
  req: MockRequest,
  parts: string[],
): MockResult | undefined {
  switch (parts[0]) {
    case 'vouchers':
      return resolveVouchers(req, parts);
    case 'flash-sales':
      return resolveFlashSales(admin, req, parts);
    case 'returns':
      return resolveReturns(admin, req, parts);
    case 'support':
      return resolveSupport(admin, req, parts);
    case 'customers':
      return req.method === 'GET' ? resolveCustomers(admin) : undefined;
    case 'newsletter':
      return req.method === 'GET' ? resolveSubscribers(req.searchParams) : undefined;
    case 'webhooks':
    case 'webhook-deliveries':
    case 'queue':
      return resolveWebhooks(req, parts);
    case 'audit-logs':
      return req.method === 'GET' ? resolveAuditLogs(req.searchParams) : undefined;
    default:
      return undefined;
  }
}
