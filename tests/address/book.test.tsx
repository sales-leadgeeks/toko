import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClient, mockAddressHandlers, withQueryClient } from './utils';

import type { Address } from '@/entities/address/types';
import { AddressBook, type AddressBookProps } from '@/entities/address/ui/AddressBook';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const address = (id: string, receiverName: string, isDefault = false): Address => ({
  id,
  receiverName,
  phone: '081234567890',
  addressLine1: `Jl. ${receiverName} 1`,
  city: 'Jakarta Selatan',
  province: 'DKI Jakarta',
  postalCode: '12190',
  country: 'ID',
  isDefault,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
});

function renderBook(props: AddressBookProps = {}) {
  return render(<AddressBook userIdOrGuestId="user-1" {...props} />, {
    wrapper: withQueryClient(createQueryClient()),
  });
}

const card = (name: string) => screen.getByText(name).closest('article')!;

describe('address book', () => {
  it('changes only the edited field', async () => {
    const user = userEvent.setup();
    mockAddressHandlers([address('a1', 'Budi', true)]);
    const patched = vi.fn();
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PATCH') void request.clone().json().then(patched);
    });
    renderBook();

    await user.click(await screen.findByRole('button', { name: 'Ubah alamat Budi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ubah alamat' });
    const name = within(dialog).getByLabelText('Nama penerima');
    await user.clear(name);
    await user.type(name, 'Budi Santoso');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));

    expect(await screen.findByText('Budi Santoso')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(patched).toHaveBeenCalledWith({ receiverName: 'Budi Santoso' });
    server.events.removeAllListeners();
  });

  it('keeps what was typed when saving fails', async () => {
    const user = userEvent.setup();
    mockAddressHandlers([address('a1', 'Budi', true)]);
    server.use(
      http.patch(apiPath('/addresses/:id'), () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    );
    renderBook();

    await user.click(await screen.findByRole('button', { name: 'Ubah alamat Budi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ubah alamat' });
    const name = within(dialog).getByLabelText('Nama penerima');
    await user.clear(name);
    await user.type(name, 'Budi Santoso');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));

    await waitFor(() => expect(name).toBeEnabled());
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Simpan perubahan' })).toBeEnabled(),
    );
    expect(name).toHaveValue('Budi Santoso');
  });

  it('removes the address details when they are emptied', async () => {
    const user = userEvent.setup();
    mockAddressHandlers([{ ...address('a1', 'Budi', true), addressLine2: 'Lantai 5' }]);
    const patched = vi.fn();
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PATCH') void request.clone().json().then(patched);
    });
    renderBook();

    await user.click(await screen.findByRole('button', { name: 'Ubah alamat Budi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ubah alamat' });
    await user.clear(within(dialog).getByLabelText(/Detail alamat/));
    await user.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));

    // The API keeps a field that is left out.
    await waitFor(() => expect(patched).toHaveBeenCalledWith({ addressLine2: '' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    server.events.removeAllListeners();
  });

  it('asks before deleting and can be cancelled', async () => {
    const user = userEvent.setup();
    mockAddressHandlers([address('a1', 'Budi', true), address('a2', 'Sari')]);
    renderBook();

    await user.click(await screen.findByRole('button', { name: 'Hapus alamat Sari' }));
    await user.click(await screen.findByRole('button', { name: 'Batal' }));
    expect(screen.getByText('Sari')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Hapus alamat Sari' }));
    const dialog = await screen.findByRole('dialog', { name: 'Hapus alamat' });
    expect(dialog).toHaveTextContent('Jl. Sari 1');
    await user.click(within(dialog).getByRole('button', { name: 'Hapus' }));
    await waitFor(() => expect(screen.queryByText('Sari')).not.toBeInTheDocument());
    expect(screen.getByText('Budi')).toBeInTheDocument();
  });

  it('moves the default mark', async () => {
    const user = userEvent.setup();
    mockAddressHandlers([address('a1', 'Budi', true), address('a2', 'Sari')]);
    renderBook();

    await user.click(
      await screen.findByRole('button', { name: 'Jadikan alamat Sari sebagai alamat utama' }),
    );
    await waitFor(() => expect(within(card('Sari')).getByText('Utama')).toBeInTheDocument());
    expect(within(card('Budi')).queryByText('Utama')).not.toBeInTheDocument();
  });

  it('selects an address by its button and protects the one in use from deletion', async () => {
    const user = userEvent.setup();
    const onSelectAddress = vi.fn();
    mockAddressHandlers([address('a1', 'Budi', true), address('a2', 'Sari')]);
    renderBook({
      selectable: true,
      selectedAddressId: 'a1',
      disableDeleteIds: ['a1'],
      onSelectAddress,
    });

    await screen.findByText('Budi');
    expect(within(card('Budi')).getByText('Dipilih')).toBeInTheDocument();
    expect(
      within(card('Budi')).getByRole('button', { name: /^Alamat sedang digunakan/ }),
    ).toBeDisabled();
    await user.click(within(card('Sari')).getByRole('button', { name: 'Gunakan alamat ini' }));
    expect(onSelectAddress).toHaveBeenCalledTimes(1);
    expect(onSelectAddress).toHaveBeenCalledWith(expect.objectContaining({ id: 'a2' }));
  });

  it('explains an empty book and a failed one', async () => {
    const user = userEvent.setup();
    server.use(http.get(apiPath('/addresses'), () => HttpResponse.json({}, { status: 500 })));
    renderBook();
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    mockAddressHandlers([]);
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Belum ada alamat tersimpan')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
