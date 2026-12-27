/** Form state, validation and payload of the admin voucher form. */
import { datetimeLocalToIso, isoToDatetimeLocal } from './datetime-local';
import { checkSchedule } from './schedule';
import type { AdminVoucher, AdminVoucherInput, AdminVoucherKind } from './types';

import { ApiClientError } from '@/lib/api/apiClient';

/** Numbers stay text while typing, so an empty or half-typed value is never read as 0. */
export interface VoucherForm {
  code: string;
  kind: AdminVoucherKind;
  /** Percent (up to two decimals) for percent vouchers, whole rupiah for fixed ones. */
  amount: string;
  minSpend: string;
  usageLimit: string;
  perUserLimit: string;
  /** WIB `datetime-local` values. */
  validFrom: string;
  validTo: string;
  priority: string;
}

export type VoucherField = keyof VoucherForm;

/** Message keys under `admin.vouchers.errors`. */
export type VoucherFieldError =
  | 'codeRequired'
  | 'codeFormat'
  | 'codeTaken'
  | 'percentRange'
  | 'percentDecimals'
  | 'amountPositive'
  | 'minSpend'
  | 'limit'
  | 'dateInvalid'
  | 'endBeforeStart'
  | 'priority';

export type VoucherFormErrors = Partial<Record<VoucherField, VoucherFieldError>>;

/** `priority` when the admin does not choose one (`VOUCHER_DEFAULT_PRIORITY` in the API). */
const DEFAULT_PRIORITY = '100';
/** The API stores limits and priority as 32-bit integers. */
const MAX_INT32 = 2_147_483_647;
/** The code is a path segment of the update and delete endpoints. */
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,63}$/;

export const EMPTY_VOUCHER_FORM: VoucherForm = {
  code: '',
  kind: 'percent',
  amount: '',
  minSpend: '',
  usageLimit: '',
  perUserLimit: '',
  validFrom: '',
  validTo: '',
  priority: DEFAULT_PRIORITY,
};

export function voucherToForm(voucher: AdminVoucher): VoucherForm {
  return {
    code: voucher.code,
    kind: voucher.kind,
    amount: String(voucher.kind === 'percent' ? (voucher.percentBps ?? 0) / 100 : voucher.value),
    minSpend: voucher.minSpend > 0 ? String(voucher.minSpend) : '',
    usageLimit: voucher.usageLimit == null ? '' : String(voucher.usageLimit),
    perUserLimit: voucher.perUserLimit == null ? '' : String(voucher.perUserLimit),
    validFrom: isoToDatetimeLocal(voucher.validFrom),
    validTo: isoToDatetimeLocal(voucher.validTo),
    priority: String(voucher.priority),
  };
}

/** Basis points of a typed percentage (`12,5` or `12.5` is 1250), or `null` when it is not a number. */
export function percentToBps(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

function hasMoreThanTwoDecimals(value: string): boolean {
  return /[.,]\d{3,}$/.test(value.trim());
}

/** A whole number without sign or separators, or `null`. */
function wholeNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return Number.isSafeInteger(number) ? number : null;
}

export function validateVoucherForm(
  form: VoucherForm,
  options: { editing?: boolean } = {},
): VoucherFormErrors {
  const errors: VoucherFormErrors = {};

  // An existing code cannot be changed, so an unusual one must not block the edit.
  const code = form.code.trim().toUpperCase();
  if (!code) errors.code = 'codeRequired';
  else if (!options.editing && !CODE_PATTERN.test(code)) errors.code = 'codeFormat';

  if (form.kind === 'percent') {
    const bps = percentToBps(form.amount);
    if (bps === null || bps > 10_000) errors.amount = 'percentRange';
    else if (hasMoreThanTwoDecimals(form.amount)) errors.amount = 'percentDecimals';
    else if (bps < 1) errors.amount = 'percentRange';
  } else {
    const amount = wholeNumber(form.amount);
    if (amount === null || amount < 1) errors.amount = 'amountPositive';
  }

  if (form.minSpend.trim() && wholeNumber(form.minSpend) === null) errors.minSpend = 'minSpend';
  for (const field of ['usageLimit', 'perUserLimit'] as const) {
    if (!form[field].trim()) continue;
    const limit = wholeNumber(form[field]);
    if (limit === null || limit < 1 || limit > MAX_INT32) errors[field] = 'limit';
  }
  const priority = wholeNumber(form.priority);
  if (priority === null || priority > MAX_INT32) errors.priority = 'priority';

  const { problem } = checkSchedule(form.validFrom, form.validTo);
  if (problem === 'startInvalid') errors.validFrom = 'dateInvalid';
  else if (problem === 'endInvalid') errors.validTo = 'dateInvalid';
  else if (problem === 'endBeforeStart') errors.validTo = 'endBeforeStart';

  return errors;
}

/**
 * The API replaces the whole voucher on update, so the settings this form does not show (product,
 * category and brand scope, combinable) are sent back unchanged from `editing`. Call it with a
 * form that passed `validateVoucherForm`.
 */
export function voucherFormToInput(
  form: VoucherForm,
  editing?: AdminVoucher | null,
): AdminVoucherInput {
  const percent = form.kind === 'percent';
  const optional = (value: string) => (value.trim() === '' ? null : Number(value.trim()));
  return {
    code: editing ? editing.code : form.code.trim().toUpperCase(),
    kind: form.kind,
    // Percent discounts live in basis points and leave `value` at 0.
    value: percent ? 0 : Number(form.amount.trim()),
    percentBps: percent ? percentToBps(form.amount) : null,
    minSpend: optional(form.minSpend) ?? 0,
    usageLimit: optional(form.usageLimit),
    perUserLimit: optional(form.perUserLimit),
    validFrom: datetimeLocalToIso(form.validFrom) || null,
    validTo: datetimeLocalToIso(form.validTo) || null,
    priority: Number(form.priority.trim()),
    combinable: editing?.combinable ?? false,
    productIds: editing?.productIds ?? [],
    categoryIds: editing?.categoryIds ?? [],
    brandIds: editing?.brandIds ?? [],
  };
}

/** Whether the voucher is limited to some products, categories or brands. */
export function isVoucherScoped(voucher: AdminVoucher): boolean {
  return [voucher.productIds, voucher.categoryIds, voucher.brandIds].some(
    (ids) => (ids?.length ?? 0) > 0,
  );
}

/** Message keys under `admin.vouchers.apiErrors`. */
export type VoucherApiError = 'codeTaken' | 'notFound' | 'inUse' | 'invalid';

/**
 * What the API refused. Today's handler answers `CONFLICT` for a duplicate code (create) and for a
 * used voucher (delete), `NOT_FOUND`, and `BAD_REQUEST`; `VOUCHER_*` codes are matched by meaning.
 */
export function voucherApiError(
  error: unknown,
  action: 'create' | 'update' | 'delete',
): VoucherApiError | null {
  if (!(error instanceof ApiClientError)) return null;
  const { code, status } = error;
  if (status === 404) return 'notFound';
  if (status === 409) return action === 'delete' ? 'inUse' : 'codeTaken';
  if (/^VOUCHER_.*(EXISTS|TAKEN|DUPLICATE)/.test(code)) return 'codeTaken';
  if (code.startsWith('VOUCHER_') || status === 400 || status === 422) return 'invalid';
  return null;
}
