/** Form state, validation and payload of the admin flash-sale form. */
import { datetimeLocalToIso, isoToDatetimeLocal } from './datetime-local';
import { checkSchedule } from './schedule';
import { slugify } from './slug';
import type {
  AdminFlashSale,
  AdminFlashSaleInput,
  AdminFlashSaleUpdateInput,
  AdminFlashSaleStatus,
  AdminProduct,
} from './types';

import { ApiClientError } from '@/lib/api/apiClient';

export interface FlashSaleItemForm {
  /** Present for items the campaign already has. */
  id?: string;
  productId: string;
  title: string;
  originalPrice: number;
  /** Units sold in this campaign; an item with sales keeps its row. */
  soldCount: number;
  salePrice: string;
  /** Empty means no limit. */
  stockLimit: string;
}

export interface FlashSaleForm {
  name: string;
  slug: string;
  status: AdminFlashSaleStatus;
  /** WIB `datetime-local` values. */
  startsAt: string;
  endsAt: string;
  items: FlashSaleItemForm[];
}

/** Message keys under `admin.flashSales.form.errors`. */
export type FlashSaleFieldError =
  | 'nameRequired'
  | 'slugRequired'
  | 'startRequired'
  | 'endRequired'
  | 'dateInvalid'
  | 'endBeforeStart'
  | 'endInPast'
  | 'productRequired';

export type FlashSaleItemError = 'salePrice' | 'salePriceTooHigh' | 'stockLimit' | 'stockBelowSold';

export interface FlashSaleFormErrors {
  name?: FlashSaleFieldError;
  slug?: FlashSaleFieldError;
  startsAt?: FlashSaleFieldError;
  endsAt?: FlashSaleFieldError;
  items?: FlashSaleFieldError;
  /** By item index. */
  itemFields?: Record<
    number,
    { salePrice?: FlashSaleItemError; stockLimit?: FlashSaleItemError } | undefined
  >;
}

export const EMPTY_FLASH_SALE_FORM: FlashSaleForm = {
  name: '',
  slug: '',
  status: 'DRAFT',
  startsAt: '',
  endsAt: '',
  items: [],
};

export function flashSaleToForm(sale: AdminFlashSale): FlashSaleForm {
  return {
    name: sale.name,
    slug: sale.slug,
    status: sale.status,
    startsAt: isoToDatetimeLocal(sale.startsAt),
    endsAt: isoToDatetimeLocal(sale.endsAt),
    items: sale.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      title: item.title,
      originalPrice: item.originalPrice,
      soldCount: item.soldCount,
      salePrice: String(item.salePrice),
      stockLimit: item.stockLimit == null ? '' : String(item.stockLimit),
    })),
  };
}

export function productToFlashSaleItem(product: AdminProduct): FlashSaleItemForm {
  return {
    productId: product.id,
    title: product.title,
    originalPrice: product.price,
    soldCount: 0,
    salePrice: '',
    stockLimit: '',
  };
}

const WHOLE_NUMBER = /^\d+$/;

/** The same rules the API enforces on create and update, so a refusal is the exception. */
export function validateFlashSaleForm(
  form: FlashSaleForm,
  now: Date = new Date(),
): FlashSaleFormErrors {
  const errors: FlashSaleFormErrors = {};
  if (!form.name.trim()) errors.name = 'nameRequired';
  else if (!(form.slug.trim() || slugify(form.name))) errors.slug = 'slugRequired';

  const { problem, endIsPast } = checkSchedule(form.startsAt, form.endsAt, now);
  if (!form.startsAt) errors.startsAt = 'startRequired';
  else if (problem === 'startInvalid') errors.startsAt = 'dateInvalid';
  if (!form.endsAt) errors.endsAt = 'endRequired';
  else if (problem === 'endInvalid') errors.endsAt = 'dateInvalid';
  else if (problem === 'endBeforeStart') errors.endsAt = 'endBeforeStart';
  else if (endIsPast && (form.status === 'SCHEDULED' || form.status === 'ACTIVE')) {
    errors.endsAt = 'endInPast';
  }

  if (form.items.length === 0) errors.items = 'productRequired';
  form.items.forEach((item, index) => {
    const found: { salePrice?: FlashSaleItemError; stockLimit?: FlashSaleItemError } = {};
    const price = Number(item.salePrice);
    if (!WHOLE_NUMBER.test(item.salePrice.trim()) || price < 1) found.salePrice = 'salePrice';
    else if (price >= item.originalPrice) found.salePrice = 'salePriceTooHigh';
    if (item.stockLimit.trim()) {
      const limit = Number(item.stockLimit);
      if (!WHOLE_NUMBER.test(item.stockLimit.trim()) || limit < 1) found.stockLimit = 'stockLimit';
      else if (limit < item.soldCount) found.stockLimit = 'stockBelowSold';
    }
    if (found.salePrice || found.stockLimit) {
      errors.itemFields = { ...errors.itemFields, [index]: found };
    }
  });
  return errors;
}

/** Call it with a form that passed `validateFlashSaleForm`. */
export function flashSaleFormToInput(
  form: FlashSaleForm,
): AdminFlashSaleInput & { items: Array<AdminFlashSaleInput['items'][number] & { id?: string }> } {
  return {
    name: form.name.trim(),
    slug: form.slug.trim() || slugify(form.name),
    status: form.status,
    startsAt: datetimeLocalToIso(form.startsAt),
    endsAt: datetimeLocalToIso(form.endsAt),
    items: form.items.map((item) => ({
      // Existing items keep their id so the backend updates them in place.
      ...(item.id ? { id: item.id } : {}),
      productId: item.productId,
      salePrice: Number(item.salePrice),
      // Empty is sent as an explicit null (no limit).
      stockLimit: item.stockLimit.trim() === '' ? null : Number(item.stockLimit),
    })),
  };
}

/**
 * Only what was changed in the form, so a save does not undo what a colleague changed since. The
 * status is never part of it: it has its own control, and an old one would revive an ended sale.
 */
export function flashSaleChanges(
  form: FlashSaleForm,
  loaded: FlashSaleForm,
): AdminFlashSaleUpdateInput {
  const { status: _status, ...next } = flashSaleFormToInput(form);
  const previous = flashSaleFormToInput(loaded);
  return Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(previous[key as keyof typeof previous]),
    ),
  );
}

/** Whether somebody else changed the products of a sale since `loaded`; units sold do not count. */
export function haveItemsChanged(current: FlashSaleForm, loaded: FlashSaleForm): boolean {
  const itemsOf = (form: FlashSaleForm) =>
    JSON.stringify(
      flashSaleFormToInput(form).items.sort((a, b) => a.productId.localeCompare(b.productId)),
    );
  return itemsOf(current) !== itemsOf(loaded);
}

export type FlashSaleState = 'draft' | 'upcoming' | 'live' | 'ended';

/**
 * What customers see now. The API offers `SCHEDULED` and `ACTIVE` campaigns alike while the clock
 * is inside their window, so the stored status alone would mislead.
 */
export function flashSaleState(
  sale: Pick<AdminFlashSale, 'status' | 'startsAt' | 'endsAt'>,
  now: Date = new Date(),
): FlashSaleState {
  if (sale.status === 'DRAFT') return 'draft';
  if (sale.status === 'ENDED' || new Date(sale.endsAt) <= now) return 'ended';
  return new Date(sale.startsAt) > now ? 'upcoming' : 'live';
}

/** Message keys under `admin.flashSales.apiErrors`. */
export type FlashSaleApiError =
  | 'itemsChanged'
  | 'slugTaken'
  | 'itemHasSales'
  | 'busy'
  | 'endInPast'
  | 'salePriceTooHigh'
  | 'productMissing'
  | 'notFound'
  | 'invalid';

/**
 * What the API refused. `details.field` names the field on updates; create only sends a message,
 * and the three 409 cases share the code `CONFLICT`, so those are told apart by their text.
 */
export function flashSaleApiError(error: unknown): FlashSaleApiError | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.status === 404) return 'notFound';
  if (error.status === 409) {
    if (error.code === 'ITEMS_CHANGED') return 'itemsChanged';
    if (/slug/i.test(error.message)) return 'slugTaken';
    return /sales|reservation/i.test(error.message) ? 'itemHasSales' : 'busy';
  }
  if (error.status !== 400 && error.status !== 422) return null;
  const field = error.details?.field;
  if (field === 'salePrice' || /salePrice/.test(error.message)) return 'salePriceTooHigh';
  if (field === 'productId' || /productId/.test(error.message)) return 'productMissing';
  return field === 'endsAt' ? 'endInPast' : 'invalid';
}
