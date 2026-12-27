import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  value: { isAuthenticated: false, isLoading: false, user: null as { id: string } | null },
}));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => auth.value,
  useOptionalAuth: () => auth.value,
}));

import { FavToggle } from '@/entities/favorites/ui/FavToggle';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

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

  it('is disabled until the server has answered', async () => {
    const user = userEvent.setup();
    auth.value = { isAuthenticated: true, isLoading: false, user: { id: 'user-1' } };
    setAccessToken('mock-access-token');
    let answer = () => {};
    const isAnswered = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.get(apiPath('/favorites'), () => HttpResponse.json({ data: [] })),
      http.post(apiPath('/favorites'), async () => {
        await isAnswered;
        return HttpResponse.json({ data: { favorited: true } });
      }),
    );
    renderWithClient(<FavToggle product={product('test-disabled')} />);
    const button = screen.getByRole('button');

    await user.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    answer();
    await waitFor(() => expect(button).toBeEnabled());
  });
});
