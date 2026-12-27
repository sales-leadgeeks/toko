// @vitest-environment node
import { NextRequest } from 'next/server';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/og/route';
import { ApiClientError } from '@/lib/api/errors';
import { OG_PAGES } from '@/shared/seo/og';
import { PUBLIC_PAGES } from '@/shared/seo/pages';
import { ogImageUrl } from '@/shared/seo/seo';

const { getProduct, images } = vi.hoisted(() => ({
  getProduct: vi.fn(),
  images: [] as ReactNode[],
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/api/server-catalog', () => ({ serverCatalogApi: { getProduct } }));
vi.mock('next/og', () => ({
  ImageResponse: class {
    constructor(element: ReactNode) {
      images.push(element);
    }
  },
}));

/** Every text in the picture, in order. */
function textOf(node: ReactNode): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(textOf);
  if (node && typeof node === 'object' && 'props' in node) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return [];
}

async function draw(url: string) {
  await GET(new NextRequest(new URL(url, 'https://shop.example')));
  return textOf(images.at(-1));
}

const PLAIN = ['toko', 'toko', 'Belanja online di Indonesia'];

describe('/api/og', () => {
  beforeEach(() => {
    getProduct.mockReset();
    getProduct.mockResolvedValue({ title: 'Kemeja Linen' });
  });

  it('names a page of the shop in the requested language', async () => {
    expect(await draw(ogImageUrl('id', { page: 'products' }))).toContain('Produk');
    expect(await draw(ogImageUrl('en', { page: 'terms' }))).toEqual([
      'toko',
      'Terms and Conditions',
      'Online shopping in Indonesia',
    ]);
    expect(OG_PAGES).toEqual(expect.arrayContaining(Object.keys(PUBLIC_PAGES)));
  });

  it('reads the name of a product from the catalog', async () => {
    expect(await draw(ogImageUrl('id', { product: 'kemeja-linen-1.5' }))).toContain('Kemeja Linen');
    expect(getProduct).toHaveBeenCalledWith('kemeja-linen-1.5');
  });

  it('cuts a very long name', async () => {
    getProduct.mockResolvedValue({ title: 'a'.repeat(500) });
    const [, title] = await draw('/api/og?product=long');
    expect(title.length).toBeLessThanOrEqual(120);
  });

  it.each([
    '/api/og',
    '/api/og?logo=1',
    '/api/og?title=Something+else&subtitle=x&price=1',
    '/api/og?page=nope',
    '/api/og?page=constructor',
    '/api/og?product=../admin/orders',
    `/api/og?product=${'a'.repeat(300)}`,
  ])('shows the plain shop image for %s', async (url) => {
    expect(await draw(url)).toEqual(PLAIN);
    expect(getProduct).not.toHaveBeenCalled();
  });

  it('shows the plain shop image when the product cannot be loaded', async () => {
    getProduct.mockRejectedValue(new ApiClientError('no', 'NOT_FOUND', 404));
    expect(await draw('/api/og?product=gone')).toEqual(PLAIN);
  });
});
