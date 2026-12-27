import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { ReviewForm } from '@/entities/reviews/ui/ReviewForm';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

vi.mock('next/navigation', () => ({ usePathname: () => '/products/kaos' }));
vi.mock('@/components/providers/AuthProvider', () => {
  const auth = { isAuthenticated: true, isLoading: false, user: { id: 'u1', name: 'Budi' } };
  return { useAuth: () => auth, useOptionalAuth: () => auth };
});

beforeEach(() => setAccessToken('token'));

it('keeps the written review when sending it fails', async () => {
  const user = userEvent.setup();
  const attempts = vi.fn();
  server.use(
    http.get(apiPath('/products/p1/reviews'), () => HttpResponse.json(null)),
    http.post(apiPath('/products/p1/reviews'), () => {
      attempts();
      return HttpResponse.json({ error: { code: 'INTERNAL' } }, { status: 500 });
    }),
  );
  renderWithIntl(<ReviewForm productId="p1" />);

  const text = 'Bahannya adem dan jahitannya rapi, cocok untuk harian.';
  await user.click(await screen.findByRole('radio', { name: /5/ }));
  await user.type(screen.getByRole('textbox'), text);
  await user.click(screen.getByRole('button', { name: /kirim/i }));

  await waitFor(() => expect(attempts).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('button', { name: /kirim/i })).toBeEnabled());
  expect(screen.getByRole('textbox')).toHaveValue(text);
});
