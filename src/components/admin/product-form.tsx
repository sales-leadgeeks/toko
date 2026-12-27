/**
 * Shared create/edit form for admin products. An edit sends only what staff changed: stock keeps
 * moving while the form is open, and an unchanged number must not undo a sale. The API replaces
 * `images` and `specs` as a whole, and updates or adds `variants` but never removes one (REQ-031).
 */
'use client';

import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { nextThumbnail, ProductImagesField } from '@/components/admin/product-images-field';
import { UnsavedChangesDialog } from '@/components/admin/unsaved-changes-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAdminBrands, useAdminCategories } from '@/entities/admin/hooks';
import { slugify } from '@/entities/admin/slug';
import type {
  AdminProductDetail,
  AdminProductInput,
  AdminProductStatus,
  AdminProductVariantInput,
} from '@/entities/admin/types';
import {
  formatVariantAttributes,
  parseVariantAttributes,
} from '@/entities/admin/variant-attributes';
import { isFormDirty, useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';

/** Sentinel for "no category/brand", since Radix Select cannot hold an empty value. */
const NONE = '__none__';

const PRODUCT_STATUSES: AdminProductStatus[] = ['published', 'draft', 'archived'];
const MAX_LOW_STOCK_THRESHOLD = 1_000_000;

interface SpecRow {
  key: string;
  value: string;
}

interface VariantRow {
  /** Present for variants that already exist server-side. */
  id?: string;
  sku: string;
  price: number;
  stock: number;
  /** `size: L, color: Black`, or a JSON object; validated on submit. */
  attributes: string;
  /** Costs the same as the product, so it moves with the product's price until edited itself. */
  followsPrice: boolean;
}

export interface ProductFormValues {
  title: string;
  slug: string;
  price: number;
  compareAt: string;
  inStock: boolean;
  thumbnail: string;
  badges: string;
  description: string;
  categoryId: string;
  brandId: string;
  status: AdminProductStatus;
  /** Empty means "use the store default". */
  lowStockThreshold: string;
  images: string[];
  specs: SpecRow[];
  variants: VariantRow[];
}

const EMPTY_VALUES: ProductFormValues = {
  title: '',
  slug: '',
  price: 0,
  compareAt: '',
  inStock: true,
  thumbnail: '',
  badges: '',
  description: '',
  categoryId: NONE,
  brandId: NONE,
  status: 'published',
  lowStockThreshold: '',
  images: [],
  specs: [],
  variants: [],
};

export function productToFormValues(product: AdminProductDetail): ProductFormValues {
  return {
    title: product.title,
    slug: product.slug,
    price: product.price,
    compareAt: product.compareAt == null ? '' : String(product.compareAt),
    inStock: product.inStock,
    thumbnail: product.thumbnail ?? '',
    badges: product.badges.join(', '),
    description: product.description ?? '',
    categoryId: product.categoryId ?? NONE,
    brandId: product.brandId ?? NONE,
    status: product.status ?? 'published',
    lowStockThreshold: product.lowStockThreshold == null ? '' : String(product.lowStockThreshold),
    images: product.images.map((image) => image.url),
    specs: product.specs.map((spec) => ({ key: spec.key, value: spec.value })),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku ?? '',
      price: variant.price,
      stock: variant.stock,
      attributes: formatVariantAttributes(variant.attributes),
      followsPrice: variant.price === product.price,
    })),
  };
}

/** A variant (1-based `index`) carries attributes that cannot be read. */
export class VariantAttributesError extends Error {
  constructor(readonly index: number) {
    super(`Variant ${index}: attributes cannot be read`);
    this.name = 'VariantAttributesError';
  }
}

/** True when the threshold field is empty or a whole number in 0..1000000. */
export function isValidLowStockThreshold(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === '' || (/^\d+$/.test(trimmed) && Number(trimmed) <= MAX_LOW_STOCK_THRESHOLD);
}

type CompleteInput = Required<AdminProductInput>;

/** Throws `VariantAttributesError` when a variant carries unreadable attributes. */
function completeInput(values: ProductFormValues): CompleteInput {
  const variants: AdminProductVariantInput[] = values.variants.map((variant, index) => {
    const attributes = parseVariantAttributes(variant.attributes);
    if (attributes === null) throw new VariantAttributesError(index + 1);
    return {
      id: variant.id,
      sku: variant.sku.trim() || null,
      price: Math.max(0, Math.round(variant.price)),
      stock: Math.max(0, Math.round(variant.stock)),
      attributes,
    };
  });

  return {
    title: values.title.trim(),
    slug: values.slug.trim() || slugify(values.title),
    price: Math.max(0, Math.round(values.price)),
    compareAt: values.compareAt === '' ? null : Math.max(0, Math.round(Number(values.compareAt))),
    // The cart sells variants, so a product with variants is in stock when one of them is.
    inStock: variants.length > 0 ? variants.some(({ stock }) => (stock ?? 0) > 0) : values.inStock,
    thumbnail: values.thumbnail.trim() || null,
    badges: values.badges
      .split(',')
      .map((badge) => badge.trim())
      .filter(Boolean),
    description: values.description.trim() || null,
    categoryId: values.categoryId === NONE ? null : values.categoryId,
    brandId: values.brandId === NONE ? null : values.brandId,
    status: values.status,
    // Empty clears the override (null), so the store default applies.
    lowStockThreshold:
      values.lowStockThreshold.trim() === '' ? null : Number(values.lowStockThreshold.trim()),
    images: values.images.map((url) => url.trim()).filter(Boolean),
    specs: values.specs
      .map((spec) => ({ key: spec.key.trim(), value: spec.value.trim() }))
      .filter(({ key }) => key !== ''),
    variants,
  };
}

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function changedVariants(next: CompleteInput, previous: CompleteInput): AdminProductVariantInput[] {
  return next.variants.flatMap((variant) => {
    const before = previous.variants.find(({ id }) => id && id === variant.id);
    if (!before) return [variant];
    if (isSame(variant, before)) return [];
    const { id, attributes } = variant;
    // Attributes always go along: the API empties them when they are missing.
    return [
      {
        id,
        attributes,
        ...(variant.sku !== before.sku ? { sku: variant.sku } : {}),
        ...(variant.price !== before.price ? { price: variant.price } : {}),
        ...(variant.stock !== before.stock ? { stock: variant.stock } : {}),
      },
    ];
  });
}

/**
 * The request body: everything for a new product, only the changes for one loaded as `initial`.
 * Throws `VariantAttributesError` when a variant carries unreadable attributes.
 */
export function formValuesToInput(
  values: ProductFormValues,
  initial?: ProductFormValues,
): AdminProductInput {
  const next = completeInput(values);
  if (!initial) return next;
  const previous = completeInput(initial);
  const changes = Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) =>
        key !== 'variants' &&
        key !== 'inStock' &&
        !isSame(value, previous[key as keyof CompleteInput]),
    ),
  ) as AdminProductInput;

  const variants = changedVariants(next, previous);
  if (variants.length > 0) changes.variants = variants;
  // The stored flag can disagree with the variants, so state it whenever their stock is touched.
  const stockChanged = variants.some(({ stock }) => stock !== undefined);
  if (stockChanged || next.inStock !== initial.inStock) {
    changes.inStock = next.inStock;
  }
  return changes;
}

/**
 * Continues an edit after a refused save. The API saves step by step, so parts of the request may be
 * stored: what staff changed stays, everything else follows the product as it is now, and variants
 * that were already added get their id, so the next save does not add them again.
 */
export function rebaseFormValues(
  values: ProductFormValues,
  baseline: ProductFormValues,
  current: ProductFormValues,
): ProductFormValues {
  const merge = <T extends object>(mine: T, before: T, now: T): T =>
    Object.fromEntries(
      Object.entries(mine).map(([key, value]) => [
        key,
        isSame(value, before[key as keyof T]) ? now[key as keyof T] : value,
      ]),
    ) as T;

  const known = new Set(baseline.variants.map(({ id }) => id));
  const added = current.variants.filter(({ id }) => !known.has(id));
  // The database returns attributes in an order of its own.
  const identity = ({ sku, attributes, price }: VariantRow) =>
    sku.trim() ||
    JSON.stringify([price, Object.entries(parseVariantAttributes(attributes) ?? {}).sort()]);

  const variants = values.variants.map((variant) => {
    if (!variant.id) {
      const index = added.findIndex((candidate) => identity(candidate) === identity(variant));
      return index < 0 ? variant : { ...variant, id: added.splice(index, 1)[0].id };
    }
    const before = baseline.variants.find(({ id }) => id === variant.id);
    const now = current.variants.find(({ id }) => id === variant.id);
    return before && now ? merge(variant, before, now) : variant;
  });
  return { ...merge(values, baseline, current), variants: [...variants, ...added] };
}

/**
 * A price of 0 is shown empty and refused, so that a forgotten price is asked for. A product that is
 * stored with 0, for example by an import, can still be edited.
 */
function priceField(price: number, stored: number | undefined) {
  return stored === 0 ? { min: 0, value: price } : { min: 1, value: price || '' };
}

/** The 1-based row of a specification that has a name or a value but not both. */
function incompleteSpec(specs: SpecRow[]): number | null {
  const index = specs.findIndex(({ key, value }) => Boolean(key.trim()) !== Boolean(value.trim()));
  return index < 0 ? null : index + 1;
}

export interface ProductFormProps {
  initialValues?: ProductFormValues;
  submitLabel: string;
  saving: boolean;
  /**
   * Resolve `true` once the product is saved, so the unsaved-changes guard stands down. After a
   * refused save resolve the product as it is stored now, and the form goes on from there.
   */
  onSubmit: (input: AdminProductInput) => Promise<boolean | ProductFormValues>;
  onError: (message: string) => void;
  onCancel: () => void;
}

export function ProductForm({
  initialValues,
  submitLabel,
  saving,
  onSubmit,
  onError,
  onCancel,
}: ProductFormProps) {
  const t = useTranslations('admin.productForm');
  const tStatus = useTranslations('admin.catalog.status');
  const tCommon = useTranslations('admin.common');
  const [values, setValues] = useState<ProductFormValues>(initialValues ?? EMPTY_VALUES);
  /** Last saved (or initial) values; the guard compares against these. */
  const [baseline, setBaseline] = useState<ProductFormValues>(values);
  /** The product exists, so only changes are sent. */
  const [isStored, setIsStored] = useState(initialValues !== undefined);
  const guard = useUnsavedChangesGuard(isFormDirty(values, baseline));
  // Once the slug is hand-edited, stop deriving it from the title.
  const [slugTouched, setSlugTouched] = useState(Boolean(initialValues?.slug));

  const categories = useAdminCategories();
  const brands = useAdminBrands();

  const update = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const storedPriceOf = ({ id }: VariantRow) =>
    id ? initialValues?.variants.find((variant) => variant.id === id)?.price : undefined;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!values.title.trim()) {
      onError(t('errors.titleRequired'));
      return;
    }
    if (!isValidLowStockThreshold(values.lowStockThreshold)) {
      onError(t('errors.lowStockThreshold'));
      return;
    }
    const specRow = incompleteSpec(values.specs);
    if (specRow !== null) {
      onError(t('errors.specIncomplete', { index: specRow }));
      return;
    }
    let input: AdminProductInput;
    try {
      input = formValuesToInput(values, isStored ? baseline : undefined);
    } catch (error) {
      onError(
        error instanceof VariantAttributesError
          ? t('errors.variantAttributes', { index: error.index })
          : t('errors.invalid'),
      );
      return;
    }
    const saved = await onSubmit(input);
    if (saved === true) {
      setBaseline(values);
    } else if (saved) {
      setIsStored(true);
      setValues(rebaseFormValues(values, baseline, saved));
      setBaseline(saved);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="product-form">
      <Card>
        <CardHeader>
          <CardTitle as="h2">{t('basics')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="product-title">{t('title')}</Label>
              <Input
                id="product-title"
                data-testid="product-form-title"
                value={values.title}
                onChange={(event) => {
                  const title = event.target.value;
                  setValues((current) => ({
                    ...current,
                    title,
                    slug: slugTouched ? current.slug : slugify(title),
                  }));
                }}
                placeholder={t('titlePlaceholder')}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-slug">{t('slug')}</Label>
              <Input
                id="product-slug"
                data-testid="product-form-slug"
                value={values.slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  update('slug', event.target.value);
                }}
                placeholder={t('slugPlaceholder')}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-price">{t('price')}</Label>
              <Input
                id="product-price"
                data-testid="product-form-price"
                type="number"
                min={priceField(values.price, initialValues?.price).min}
                value={priceField(values.price, initialValues?.price).value}
                onChange={(event) => {
                  const price = Number(event.target.value);
                  setValues((current) => ({
                    ...current,
                    price,
                    variants: current.variants.map((variant) =>
                      variant.followsPrice ? { ...variant, price } : variant,
                    ),
                  }));
                }}
                aria-describedby={values.variants.length > 0 ? 'product-price-hint' : undefined}
                required
              />
              {values.variants.length > 0 ? (
                <p id="product-price-hint" className="text-xs text-muted-foreground">
                  {t('priceHint')}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-compare-at">{t('compareAt')}</Label>
              <Input
                id="product-compare-at"
                data-testid="product-form-compare-at"
                type="number"
                min={0}
                value={values.compareAt}
                onChange={(event) => update('compareAt', event.target.value)}
                placeholder={t('optional')}
              />
              <p className="text-xs text-muted-foreground">{t('compareAtHint')}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-category">{t('category')}</Label>
              <Select
                value={values.categoryId}
                onValueChange={(value) => update('categoryId', value)}
              >
                <SelectTrigger id="product-category" data-testid="product-form-category">
                  <SelectValue placeholder={t('selectCategory')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t('noCategory')}</SelectItem>
                  {(categories.data ?? []).map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-brand">{t('brand')}</Label>
              <Select value={values.brandId} onValueChange={(value) => update('brandId', value)}>
                <SelectTrigger id="product-brand" data-testid="product-form-brand">
                  <SelectValue placeholder={t('selectBrand')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t('noBrand')}</SelectItem>
                  {(brands.data ?? []).map((brand) => (
                    <SelectItem key={brand.id} value={brand.id}>
                      {brand.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-thumbnail">{t('thumbnail')}</Label>
              <Input
                id="product-thumbnail"
                data-testid="product-form-thumbnail"
                value={values.thumbnail}
                onChange={(event) => update('thumbnail', event.target.value)}
                placeholder="https://..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-badges">{t('badges')}</Label>
              <Input
                id="product-badges"
                data-testid="product-form-badges"
                value={values.badges}
                onChange={(event) => update('badges', event.target.value)}
                placeholder="new, bestseller"
              />
              <p className="text-xs text-muted-foreground">{t('badgesHint')}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-status">{t('status')}</Label>
              <Select
                value={values.status}
                onValueChange={(value) => update('status', value as AdminProductStatus)}
              >
                <SelectTrigger
                  id="product-status"
                  data-testid="product-form-status"
                  aria-describedby="product-status-hint"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {tStatus(status)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p id="product-status-hint" className="text-xs text-muted-foreground">
                {t('statusHint')}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-low-stock">{t('lowStockThreshold')}</Label>
              <Input
                id="product-low-stock"
                data-testid="product-form-low-stock"
                inputMode="numeric"
                value={values.lowStockThreshold}
                onChange={(event) => update('lowStockThreshold', event.target.value)}
                placeholder={t('lowStockPlaceholder')}
                aria-invalid={!isValidLowStockThreshold(values.lowStockThreshold) || undefined}
                aria-describedby="product-low-stock-hint"
              />
              <p id="product-low-stock-hint" className="text-xs text-muted-foreground">
                {t('lowStockHint')}
              </p>
            </div>
          </div>

          {/* With variants, their stock decides. */}
          {values.variants.length === 0 ? (
            <div className="flex items-center gap-3">
              <Switch
                id="product-in-stock"
                aria-label={t('inStock')}
                data-testid="product-form-in-stock"
                checked={values.inStock}
                onCheckedChange={(checked) => update('inStock', checked)}
              />
              <Label htmlFor="product-in-stock">{t('inStock')}</Label>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="product-description">{t('description')}</Label>
            <Textarea
              id="product-description"
              data-testid="product-form-description"
              value={values.description}
              onChange={(event) => update('description', event.target.value)}
              rows={5}
              placeholder={t('descriptionPlaceholder')}
            />
          </div>
        </CardContent>
      </Card>

      <ProductImagesField
        images={values.images}
        thumbnail={values.thumbnail}
        onChange={(images, reason, editBase) =>
          setValues((current) => ({
            ...current,
            images,
            thumbnail: nextThumbnail(
              editBase?.thumbnail ?? current.thumbnail,
              editBase?.images ?? current.images,
              images,
              reason,
            ),
          }))
        }
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle as="h2">{t('specs')}</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => update('specs', [...values.specs, { key: '', value: '' }])}
          >
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            {t('addSpec')}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {values.specs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noSpecs')}</p>
          ) : (
            values.specs.map((spec, index) => (
              <div key={index} className="flex items-center gap-2">
                <Input
                  value={spec.key}
                  onChange={(event) => {
                    const next = [...values.specs];
                    next[index] = { ...spec, key: event.target.value };
                    update('specs', next);
                  }}
                  placeholder={t('specNamePlaceholder')}
                  aria-label={t('specName', { index: index + 1 })}
                />
                <Input
                  value={spec.value}
                  onChange={(event) => {
                    const next = [...values.specs];
                    next[index] = { ...spec, value: event.target.value };
                    update('specs', next);
                  }}
                  placeholder="1.2 kg"
                  aria-label={t('specValue', { index: index + 1 })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('removeSpec', { index: index + 1 })}
                  onClick={() =>
                    update(
                      'specs',
                      values.specs.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle as="h2">{t('variants')}</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              update('variants', [
                ...values.variants,
                {
                  sku: '',
                  price: values.price,
                  stock: 0,
                  attributes: '',
                  followsPrice: true,
                },
              ])
            }
          >
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            {t('addVariant')}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {values.variants.some(({ id }) => id) ? (
            <p className="text-sm text-muted-foreground">{t('savedVariantsHint')}</p>
          ) : null}
          {values.variants.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noVariants')}</p>
          ) : (
            values.variants.map((variant, index) => (
              <div key={variant.id ?? `new-${index}`} className="rounded-lg border p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-medium">{t('variant', { index: index + 1 })}</p>
                  {variant.id ? null : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('removeVariant', { index: index + 1 })}
                      onClick={() =>
                        update(
                          'variants',
                          values.variants.filter((_, i) => i !== index),
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor={`variant-sku-${index}`}>{t('sku')}</Label>
                    <Input
                      id={`variant-sku-${index}`}
                      value={variant.sku}
                      onChange={(event) => {
                        const next = [...values.variants];
                        next[index] = { ...variant, sku: event.target.value };
                        update('variants', next);
                      }}
                      placeholder="PRD-001-BLK"
                      // The API keeps the old SKU when it is emptied (REQ-031).
                      required={Boolean(
                        variant.id && baseline.variants.find(({ id }) => id === variant.id)?.sku,
                      )}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`variant-price-${index}`}>{t('price')}</Label>
                    <Input
                      id={`variant-price-${index}`}
                      type="number"
                      min={priceField(variant.price, storedPriceOf(variant)).min}
                      required
                      value={priceField(variant.price, storedPriceOf(variant)).value}
                      onChange={(event) => {
                        const next = [...values.variants];
                        next[index] = {
                          ...variant,
                          price: Number(event.target.value),
                          followsPrice: false,
                        };
                        update('variants', next);
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`variant-stock-${index}`}>{t('stock')}</Label>
                    <Input
                      id={`variant-stock-${index}`}
                      type="number"
                      min={0}
                      value={variant.stock}
                      onChange={(event) => {
                        const next = [...values.variants];
                        next[index] = { ...variant, stock: Number(event.target.value) };
                        update('variants', next);
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`variant-attributes-${index}`}>{t('attributes')}</Label>
                    <Input
                      id={`variant-attributes-${index}`}
                      value={variant.attributes}
                      onChange={(event) => {
                        const next = [...values.variants];
                        next[index] = { ...variant, attributes: event.target.value };
                        update('variants', next);
                      }}
                      placeholder={t('attributesPlaceholder')}
                      aria-describedby={`variant-attributes-hint-${index}`}
                    />
                    <p
                      id={`variant-attributes-hint-${index}`}
                      className="text-xs text-muted-foreground"
                    >
                      {t('attributesHint')}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button type="submit" disabled={saving} data-testid="product-form-submit">
          {saving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          {submitLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => guard.confirmNavigation(onCancel)}
          disabled={saving}
        >
          {tCommon('cancel')}
        </Button>
      </div>
      <UnsavedChangesDialog guard={guard} />
    </form>
  );
}
