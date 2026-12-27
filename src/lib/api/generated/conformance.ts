/**
 * Compile-time conformance between the hand-written client types and the shapes
 * the backend actually documents in `openapi.yaml`.
 *
 * This file exports nothing at runtime. Its only job is to fail `pnpm typecheck`
 * when the two drift apart.
 *
 * Why it exists: several production bugs came from silent casing and shape drift
 * across this boundary — pagination sent `per_page` while the client read
 * `perPage`, and `/auth/me` sent `created_at` while the client read `createdAt`.
 * Both sides compiled, both test suites passed against hand-written mocks, and
 * the fields simply arrived as `undefined` at runtime. Regenerating the schema
 * (`pnpm api:generate`) now turns that class of drift into a build error.
 *
 * Direction: assertions check that the *wire* type satisfies what client code
 * expects. Client types may legitimately be looser (extra optional fields), but
 * anything the client requires must exist on the wire with a compatible type.
 */
import type { components, paths } from './schema';

import type {
  AdminAnalyticsOverview,
  AdminCustomer,
  AdminFlashSale,
  AdminInventoryItem,
  AdminMarkRefundedResult,
  AdminOrder,
  AdminOrderDetail,
  AdminOrderStats,
  AdminPermission,
  AdminProduct,
  AdminProductDetail,
  AdminRefundNeededPayment,
  AdminTaxonomy,
  AdminVoucher,
  AdminWebhookDelivery,
  AdminWebhookEndpoint,
  DeadLetterEntry,
  QueueStats,
  RoleDefinition,
  StaffMember,
  StaffRole,
} from '@/entities/admin/types';
import type { AlertSubscription } from '@/entities/alerts/types';
import type { CheckoutPayload } from '@/entities/checkout/schemas';
import type { ApiFavoriteItem } from '@/entities/favorites/types';
import type { ApiLoyaltyProfile, ApiLoyaltyTransaction } from '@/entities/loyalty/types';
import type { ApiQuestion } from '@/entities/qa/types';
import type { ApiReview, ApiReviewStats } from '@/entities/reviews/types';
import type { PushPreferences } from '@/entities/web-push/types';
import type {
  CustomerReturn,
  SupportMessage,
  SupportTicket,
} from '@/lib/api/services/customerOperations';
import type { FlashSaleCampaign, PublicVoucher } from '@/lib/api/services/promotions';
import type {
  ApiAddressResponse,
  ApiUpdateAddressRequest,
  ApiProduct,
  AuthResponse,
  Brand,
  Cart,
  CartItem,
  Category,
  CheckoutResponse,
  Notification,
  Order,
  OrderDetail,
  OrderItem,
  OrderPayment,
  OrderPricing,
  OrderShipping,
  OrderShippingAddress,
  Pagination,
  ProductFilters,
  SessionInfo,
  Shipment,
  User,
} from '@/lib/api/types';

type Wire = components['schemas'];

/** Passes only when `T` is exactly `true`. */
type Expect<T extends true> = T;

/** True when every value of `A` is a valid `B`. */
type IsAssignable<A, B> = [A] extends [B] ? true : false;

/** True when `A` and `B` describe the same set of values. */
type IsExactly<A, B> =
  IsAssignable<A, B> extends true ? (IsAssignable<B, A> extends true ? true : false) : false;

/**
 * `true` when the client only reads fields the wire has, with compatible types;
 * otherwise the names of the fields the client invented (minus `Requested`,
 * fields asked for in docs/API_REQUESTS.md that must stay optional until then).
 */
type Reads<W, C, Requested extends PropertyKey = never> = [
  Exclude<keyof C, keyof W | Requested>,
] extends [never]
  ? IsAssignable<Required<W>, Omit<C, Requested>>
  : Exclude<keyof C, keyof W | Requested>;

/**
 * The handlers send these snake_case, but openapi.yaml spells them camelCase in
 * several schemas (REQ-019). `AuditLog` differs in every field and the payment
 * instructions, privacy, data export and settings responses have no schema, so
 * those are left out until the spec is corrected.
 */
type SpecTimestamps = 'created_at' | 'updated_at';

type Ok<Body> = Body extends { responses: { 200: { content: { 'application/json': infer J } } } }
  ? J
  : never;
type Data<Body> = NonNullable<Ok<Body> extends { data?: infer D } ? D : never>;
type Item<List> = NonNullable<List> extends (infer I)[] ? I : never;

// ---------------------------------------------------------------------------
// Pagination — checked in both directions.
//
// This is the shape that actually broke: a rename on either side must fail the
// build rather than silently yield undefined, so the key sets must match
// exactly, not merely be assignable.
// ---------------------------------------------------------------------------
type _PaginationMatches = Expect<IsExactly<Required<Wire['Pagination']>, Pagination>>;

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
type _UserSatisfiesClient = Expect<IsAssignable<Wire['User'], User>>;

// POST /auth/register answers 201 `{ data: User }` (no tokens). A client that
// types it as AuthResponse reads `accessToken` as undefined, so pin both sides.
type _RegisterData = NonNullable<
  NonNullable<
    paths['/api/v1/auth/register']['post']['responses']['201']['content']['application/json']['data']
  >
>;
type _RegisterReturnsUser = Expect<IsAssignable<_RegisterData, User>>;
type _RegisterIsNotAuthResponse = Expect<
  IsAssignable<AuthResponse, _RegisterData> extends true ? false : true
>;

// The client's role/permission vocabularies must match the documented enums
// exactly, so a role or permission added on either side fails the build.
type _StaffRoleMatches = Expect<IsExactly<Wire['Role'], StaffRole>>;
type _PermissionMatches = Expect<IsExactly<Wire['Permission'], AdminPermission>>;
type _StaffMemberMatches = Expect<IsExactly<Required<Wire['StaffMember']>, StaffMember>>;
type _RoleDefinitionMatches = Expect<IsExactly<Wire['RoleDefinition'], RoleDefinition>>;

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------
type _ProductListItemSatisfiesClient = Expect<IsAssignable<Wire['ProductListItem'], ApiProduct>>;
type _CategorySatisfiesClient = Expect<IsAssignable<Wire['Category'], Category>>;
type _BrandSatisfiesClient = Expect<IsAssignable<Wire['Brand'], Brand>>;

// ---------------------------------------------------------------------------
// Cart
//
// The client type previously declared an `imageUrl` the server never sent, so
// cart thumbnails silently rendered as null against the real API while looking
// correct under mocks. Asserting in both directions pins the key sets together:
// a field the server drops, or one the client invents, now fails the build.
// ---------------------------------------------------------------------------
type _CartItemMatches = Expect<IsExactly<Required<Wire['CartItem']>, Required<CartItem>>>;

// ---------------------------------------------------------------------------
// Addresses
//
// Address payloads use camelCase on both sides. The API schema does not expose
// the client-side timestamps, so omit those before checking assignability.
// ---------------------------------------------------------------------------
type _AddressSatisfiesClient = Expect<
  IsAssignable<Wire['Address'], Omit<ApiAddressResponse, 'createdAt' | 'updatedAt'>>
>;

// `PATCH /users/me/addresses/{addressID}` is a true partial update (`AddressPatchRequest`,
// every property optional, clearable fields nullable). Pin the body to that schema
// and require what the client sends to be assignable to it.
type _AddressPatchBody =
  paths['/api/v1/users/me/addresses/{addressID}']['patch']['requestBody']['content']['application/json'];
type _AddressPatchBodyIsSchema = Expect<IsExactly<_AddressPatchBody, Wire['AddressPatchRequest']>>;
type _AddressPatchSatisfiesWire = Expect<
  IsAssignable<ApiUpdateAddressRequest, Wire['AddressPatchRequest']>
>;

// ---------------------------------------------------------------------------
// Admin: payments needing refund
//
// The /admin/refunds page renders the list item and the mark-refunded result
// straight from the wire, so pin the hand-written types to the generated
// response shapes in both directions (field names, optionality and the
// lowercase orderStatus union).
// ---------------------------------------------------------------------------
type _RefundNeededItem = NonNullable<
  paths['/api/v1/admin/payments/refund-needed']['get']['responses']['200']['content']['application/json']['data']
>[number];
type _RefundNeededItemIsSchema = Expect<
  IsExactly<_RefundNeededItem, Wire['AdminRefundNeededPayment']>
>;
type _RefundNeededMatches = Expect<IsExactly<_RefundNeededItem, AdminRefundNeededPayment>>;
type _RefundNeededKeysMatch = Expect<
  IsExactly<Required<_RefundNeededItem>, Required<AdminRefundNeededPayment>>
>;
type _MarkRefundedData = NonNullable<
  paths['/api/v1/admin/payments/{id}/mark-refunded']['post']['responses']['200']['content']['application/json']['data']
>;
type _MarkRefundedMatches = Expect<IsExactly<_MarkRefundedData, AdminMarkRefundedResult>>;

// ---------------------------------------------------------------------------
// Product alerts
//
// The wire payload is camelCase and parsed as-is (no mapper), so the key sets
// must match exactly: a renamed field would otherwise parse to a zod error or
// silently fall back.
// ---------------------------------------------------------------------------
type _AlertSubscriptionMatches = Expect<IsExactly<Wire['AlertSubscription'], AlertSubscription>>;

// ---------------------------------------------------------------------------
// Checkout request
//
// `POST /checkout` and `POST /checkout/draft` share `CheckoutRequest`. The
// server prices shipping itself, so `shippingCost` is optional on the wire (an
// assertion that answers 409 SHIPPING_COST_CHANGED on mismatch); a client that
// made it required again, or renamed a field, must fail the build. Both request
// bodies are pinned to the client payload in both directions.
// ---------------------------------------------------------------------------
type _CheckoutBody =
  paths['/api/v1/checkout']['post']['requestBody']['content']['application/json'];
type _CheckoutDraftBody =
  paths['/api/v1/checkout/draft']['post']['requestBody']['content']['application/json'];
type _CheckoutRequestMatches = Expect<IsExactly<Wire['CheckoutRequest'], CheckoutPayload>>;
type _CheckoutBodyIsRequest = Expect<IsExactly<_CheckoutBody, Wire['CheckoutRequest']>>;
type _CheckoutDraftBodyIsRequest = Expect<IsExactly<_CheckoutDraftBody, Wire['CheckoutRequest']>>;
type _CheckoutKeysMatch = Expect<IsExactly<keyof Wire['CheckoutRequest'], keyof CheckoutPayload>>;
// The draft response (`DraftOutput`) has no schema in openapi.yaml yet (its 201
// declares no content), so it cannot be pinned here; `OrderDraftSchema` parses
// it at runtime and the mocks build it in `src/mocks/checkoutPricing.ts`.

// ---------------------------------------------------------------------------
// Q&A, reviews and search
//
// Raw snake_case rows. Extra optional fields listed here are open requests.
// ---------------------------------------------------------------------------
type _QuestionReads = Expect<
  Reads<Wire['ProductQuestion'], ApiQuestion, 'author_name' | 'answered_by_name' | 'my_vote'>
>;
type _QuestionListReads = Expect<
  IsAssignable<
    keyof Wire['QuestionListResponse']['meta'],
    'page' | 'limit' | 'total' | 'total_pages'
  >
>;
type _ReviewReads = Expect<
  Reads<
    Wire['Review'],
    ApiReview,
    'author_name' | 'helpful_count' | 'my_vote' | 'photos' | SpecTimestamps
  >
>;
type _ReviewStatsMatches = Expect<IsExactly<Wire['ReviewStats'], ApiReviewStats>>;
type _ReviewCreateBody = Expect<
  IsAssignable<{ rating: number; comment: string }, Wire['ReviewCreateRequest']>
>;
type _ProductQuery = NonNullable<paths['/api/v1/products']['get']['parameters']['query']>;
type _ProductFiltersAreSent = Expect<
  IsAssignable<Exclude<keyof ProductFilters, keyof _ProductQuery>, never>
>;

// ---------------------------------------------------------------------------
// Orders, payment, shipment, returns, support
// ---------------------------------------------------------------------------
type _OrderReads = Expect<Reads<Wire['OrderListItem'], Order, 'paymentMethod'>>;
type _OrderItemReads = Expect<Reads<Wire['OrderItem'], OrderItem, 'variantName'>>;
type _OrderPricingReads = Expect<Reads<Wire['OrderPricing'], OrderPricing>>;
type _OrderAddressReads = Expect<Reads<Wire['OrderShippingAddress'], OrderShippingAddress>>;
type _OrderShippingReads = Expect<Reads<Wire['OrderShipping'], OrderShipping>>;
type _OrderPaymentReads = Expect<Reads<Wire['OrderPayment'], OrderPayment, 'method'>>;
type _OrderDetailKeys = Expect<
  IsAssignable<Exclude<keyof OrderDetail, keyof Wire['OrderDetail']>, never>
>;
type _ShipmentReads = Expect<
  Reads<Data<paths['/api/v1/orders/{orderId}/shipment']['get']>, Shipment>
>;
type _CheckoutResponseReads = Expect<
  Reads<Wire['CheckoutResponse'], CheckoutResponse, 'paymentMethod' | 'status'>
>;
type _CartReads = Expect<Reads<Wire['Cart'], Cart>>;
type _ReturnReads = Expect<Reads<Item<Data<paths['/api/v1/returns']['get']>>, CustomerReturn>>;
type _TicketReads = Expect<
  Reads<Item<Data<paths['/api/v1/support/tickets']['get']>>, SupportTicket>
>;
type _TicketMessageReads = Expect<Reads<Wire['SupportMessage'], SupportMessage>>;

// ---------------------------------------------------------------------------
// Account: loyalty, favorites, notifications, push, privacy, sessions
// ---------------------------------------------------------------------------
type _LoyaltyProfileReads = Expect<Reads<Wire['LoyaltyProfile'], ApiLoyaltyProfile>>;
type _LoyaltyTransactionReads = Expect<Reads<Wire['LoyaltyTransaction'], ApiLoyaltyTransaction>>;
type _FavoriteReads = Expect<Reads<Wire['Favorite'], ApiFavoriteItem, SpecTimestamps>>;
type _NotificationReads = Expect<Reads<Wire['Notification'], Notification>>;
type _PushPreferencesMatch = Expect<
  IsExactly<Required<Wire['PushPreferences']['types']>, PushPreferences['types']>
>;
type _SessionReads = Expect<Reads<Wire['SessionInfo'], SessionInfo>>;

// ---------------------------------------------------------------------------
// Promotions
// ---------------------------------------------------------------------------
type _PublicVoucherReads = Expect<
  Reads<Item<Data<paths['/api/v1/vouchers']['get']>>, PublicVoucher>
>;
type _FlashSaleReads = Expect<
  Reads<Item<Data<paths['/api/v1/flash-sales']['get']>>, FlashSaleCampaign>
>;

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
type _AdminProductReads = Expect<Reads<Wire['AdminProduct'], AdminProduct>>;
type _AdminProductDetailReads = Expect<Reads<Wire['AdminProductDetail'], AdminProductDetail>>;
type _AdminTaxonomyReads = Expect<Reads<Wire['AdminTaxonomy'], AdminTaxonomy>>;
type _AdminOrderReads = Expect<Reads<Wire['AdminOrderSummary'], AdminOrder>>;
type _AdminOrderDetailReads = Expect<Reads<Wire['AdminOrderDetail'], AdminOrderDetail>>;
type _AdminOrderStatsReads = Expect<Reads<Wire['AdminOrderStats'], AdminOrderStats>>;
type _AdminVoucherReads = Expect<Reads<Wire['AdminVoucher'], AdminVoucher>>;
type _AdminFlashSaleReads = Expect<
  Reads<Data<paths['/api/v1/admin/flash-sales/{id}']['get']>, AdminFlashSale>
>;
type _AdminOverviewReads = Expect<Reads<Wire['AdminAnalyticsOverview'], AdminAnalyticsOverview>>;
type _AdminInventoryReads = Expect<
  Reads<Item<Data<paths['/api/v1/admin/inventory']['get']>>, AdminInventoryItem>
>;
type _AdminCustomerReads = Expect<
  Reads<Item<Data<paths['/api/v1/admin/customers']['get']>>, AdminCustomer>
>;
type _WebhookReads = Expect<Reads<Wire['WebhookEndpoint'], AdminWebhookEndpoint, SpecTimestamps>>;
type _WebhookDeliveryReads = Expect<
  Reads<Wire['WebhookDelivery'], AdminWebhookDelivery, SpecTimestamps>
>;
type _QueueStatsRead = Expect<Reads<Wire['AdminQueueStatsResponse'], QueueStats>>;
type _DeadLetterReads = Expect<Reads<Wire['AdminQueueDLQItem'], DeadLetterEntry>>;

// A named export keeps this a module rather than a global script, and gives the
// file a reason to be imported by the type-only barrel below.
export type ConformanceChecked = true;
