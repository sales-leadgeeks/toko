import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ReviewForm } from '@/entities/reviews/ui/ReviewForm';

vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'u1' }, isAuthenticated: true, isLoading: false }),
  useOptionalAuth: () => ({ user: { id: 'u1' }, isAuthenticated: true }),
}));

function renderWithClient(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('reviews accessibility', () => {
  it('associates the rating control with its visible label and marks it as required', () => {
    renderWithClient(<ReviewForm productId="accessible-product" />);

    const radioGroup = screen.getByRole('radiogroup');
    expect(radioGroup).toHaveAttribute('aria-labelledby');
    expect(radioGroup.getAttribute('aria-labelledby')).toMatch(/review-rating-label/);
    expect(radioGroup).toHaveAttribute('aria-required', 'true');
  });

  it('fills every star up to the chosen rating', async () => {
    renderWithClient(<ReviewForm productId="accessible-product" />);

    await userEvent.click(screen.getByRole('radio', { name: '4 bintang' }));

    expect(screen.getByRole('radio', { name: '4 bintang' })).toBeChecked();
    const filled = screen
      .getAllByRole('radio')
      .map((radio) =>
        radio.parentElement?.querySelector('svg')?.classList.contains('fill-yellow-400'),
      );
    expect(filled).toEqual([true, true, true, true, false]);
  });
});
