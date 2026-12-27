import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';

import { CompareToggle } from '@/components/product-compare-toggle';
import { useCompareStore } from '@/stores/compare-store';

describe('CompareToggle', () => {
  beforeEach(() => {
    (globalThis as { React?: typeof React }).React = React;
    useCompareStore.setState({ slugs: [] });
  });

  it('adds the product to the comparison on click', () => {
    render(<CompareToggle slug="p1" />);
    const button = screen.getByRole('button', { name: /tambahkan ke perbandingan/i });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(button);

    expect(useCompareStore.getState().slugs).toEqual(['p1']);
    expect(screen.getByRole('button', { name: /hapus dari perbandingan/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('removes the product when toggled off', () => {
    useCompareStore.setState({ slugs: ['p1'] });
    render(<CompareToggle slug="p1" />);

    fireEvent.click(screen.getByRole('button', { name: /hapus dari perbandingan/i }));
    expect(useCompareStore.getState().slugs).toEqual([]);
  });

  it('is disabled at the cap for products not already selected', () => {
    useCompareStore.setState({ slugs: ['a', 'b', 'c'] });
    render(<CompareToggle slug="p1" />);

    const button = screen.getByRole('button', { name: /maksimal 3 produk/i });
    expect(button).toBeDisabled();

    fireEvent.click(button);
    // Click is a no-op while full.
    expect(useCompareStore.getState().slugs).toEqual(['a', 'b', 'c']);
  });

  it('remains enabled at the cap for an already-selected product', () => {
    useCompareStore.setState({ slugs: ['a', 'b', 'c'] });
    render(<CompareToggle slug="a" />);

    const button = screen.getByRole('button', { name: /hapus dari perbandingan/i });
    expect(button).not.toBeDisabled();
  });
});
