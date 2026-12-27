import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import SettingsPage from '@/app/(admin)/admin/settings/page';
import { adminKeys } from '@/entities/admin/keys';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/settings',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);

describe('store settings', () => {
  beforeEach(() => setAccessToken('token'));

  // The form sends every field back, so an old value would undo a colleague's change.
  it('starts from what is stored now, not from an answer seen earlier', async () => {
    server.use(
      http.get(apiPath('/admin/settings'), () =>
        HttpResponse.json({ data: { storeName: 'Nama Baru' } }),
      ),
    );
    renderWithIntl(<SettingsPage />, {
      prepare: (client) => client.setQueryData(adminKeys.settings(), { storeName: 'Nama Lama' }),
    });
    await waitFor(() => expect(screen.getByLabelText('Nama toko')).toHaveValue('Nama Baru'));
    expect(screen.queryByDisplayValue('Nama Lama')).not.toBeInTheDocument();
  });
});
