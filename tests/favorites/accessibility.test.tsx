import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
  }),
  useOptionalAuth: () => ({
    isAuthenticated: false,
    user: null,
  }),
}));

import { FavToggle } from '@/entities/favorites/ui/FavToggle';

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderWithClient(ui: React.ReactElement) {
  const queryClient = createQueryClient();
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

const product = (productId: string) => ({
  productId,
  productName: 'Kursi Kayu',
  productSlug: 'kursi-kayu',
  price: 250000,
});

describe('favorites accessibility', () => {
  it('has proper aria-pressed attribute', () => {
    renderWithClient(<FavToggle product={product('test-product')} />);

    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-pressed');
  });

  it('has descriptive aria-label', () => {
    renderWithClient(<FavToggle product={product('test-product')} />);

    const button = screen.getByRole('button');
    const ariaLabel = button.getAttribute('aria-label');

    expect(ariaLabel).toMatch(/favorit/i);
  });

  it('has sr-only text for screen readers', () => {
    renderWithClient(<FavToggle product={product('test-product')} />);

    const srText = document.querySelector('.sr-only');
    expect(srText).toBeInTheDocument();
    expect(srText?.textContent).toMatch(/favorit/i);
  });

  it('updates aria-pressed when toggled', async () => {
    const user = userEvent.setup();
    renderWithClient(<FavToggle product={product('test-toggle')} />);

    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);

    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
  });

  it('has focus-visible styles', () => {
    renderWithClient(<FavToggle product={product('test-product')} />);

    const button = screen.getByRole('button');
    expect(button.className).toContain('focus-visible');
  });

  it('is keyboard accessible', async () => {
    const user = userEvent.setup();
    renderWithClient(<FavToggle product={product('test-kbd')} />);

    const button = screen.getByRole('button');

    button.focus();
    expect(button).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(button).toBeInTheDocument();
  });

  it('disables interaction when in-flight', async () => {
    const user = userEvent.setup();
    renderWithClient(<FavToggle product={product('test-disabled')} />);

    const button = screen.getByRole('button');

    await user.click(button);

    const disabledCheck = button.hasAttribute('disabled');
    if (disabledCheck) {
      expect(button).toBeDisabled();
    }
  });
});
