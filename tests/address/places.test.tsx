import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AddressForm } from '@/entities/address/ui/AddressForm';
import { server } from '@/mocks/server';

vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
// Leaflet needs a real layout; the form only hears where the pin is.
vi.mock('@/components/ui/location-picker', () => ({
  LocationPicker: ({ onPositionChange }: { onPositionChange: (a: number, b: number) => void }) => (
    <button type="button" onClick={() => onPositionChange(-6.2, 106.8)}>
      pin
    </button>
  ),
}));

const PLACE = {
  road: 'Jalan Merdeka',
  city: 'Bandung',
  state: 'Jawa Barat',
  postcode: '40111',
};

const answered = vi.fn();

/** What the map says about the next pin, and what the search says about a postal code. */
function serve(places: Array<Partial<typeof PLACE>>, postcodeFound?: string | null) {
  server.use(
    http.post('*/api/geocode/reverse', () =>
      HttpResponse.json({ address: places.shift() ?? {}, displayName: 'x' }),
    ),
    http.post('*/api/geocode/search', () => {
      answered();
      return HttpResponse.json(
        postcodeFound === null
          ? []
          : [{ place_id: 1, address: postcodeFound ? { postcode: postcodeFound } : {} }],
      );
    }),
  );
}

const field = (name: string) => screen.getByLabelText(name, { exact: false });
const user = userEvent.setup();

function open(values: Partial<Record<string, string>> = {}) {
  render(
    <AddressForm
      onSubmit={vi.fn()}
      defaultValues={{
        receiverName: 'Budi',
        phone: '081234567890',
        addressLine1: '',
        addressLine2: '',
        city: '',
        province: '',
        postalCode: '',
        country: 'ID',
        ...values,
      }}
    />,
  );
}

async function pin() {
  const button = screen.queryByRole('button', { name: 'pin' });
  if (!button) await user.click(screen.getByRole('button', { name: 'Buka Peta' }));
  await user.click(screen.getByRole('button', { name: 'pin' }));
  await waitFor(() =>
    expect(screen.queryByText('Mengambil detail alamat...')).not.toBeInTheDocument(),
  );
}

beforeEach(() => answered.mockClear());

describe('pinning a place on the map', () => {
  it('fills an empty form', async () => {
    serve([PLACE], '40111');
    open();
    await pin();
    await waitFor(() => expect(field('Alamat lengkap')).toHaveValue('Jalan Merdeka'));
    expect(field('Kota / Kabupaten')).toHaveValue('Bandung');
    expect(field('Provinsi')).toHaveValue('Jawa Barat');
    expect(field('Kode pos')).toHaveValue('40111');
  });

  it('keeps the street and house number that were typed', async () => {
    serve([PLACE], '40111');
    open({ addressLine1: 'Jl. Merdeka No. 12 RT 03' });
    await pin();
    await waitFor(() => expect(field('Kota / Kabupaten')).toHaveValue('Bandung'));
    expect(field('Alamat lengkap')).toHaveValue('Jl. Merdeka No. 12 RT 03');
  });

  it('empties nothing the map does not know', async () => {
    serve([{ state: 'Jawa Barat' }], '40111');
    open({ city: 'Bandung', province: 'Jabar', postalCode: '40111' });
    await pin();
    await waitFor(() => expect(field('Provinsi')).toHaveValue('Jawa Barat'));
    expect(field('Kota / Kabupaten')).toHaveValue('Bandung');
    expect(field('Kode pos')).toHaveValue('40111');
  });

  it('follows a pin that is moved, also where the new place says less', async () => {
    serve([PLACE, { ...PLACE, road: 'Jalan Asia Afrika', postcode: undefined }], null);
    open();
    await pin();
    await waitFor(() => expect(field('Kode pos')).toHaveValue('40111'));
    await pin();
    await waitFor(() => expect(field('Alamat lengkap')).toHaveValue('Jalan Asia Afrika'));
    // The first place's code would be wrong here.
    expect(field('Kode pos')).toHaveValue('');
  });
});

describe('the postal code check', () => {
  const typed = { city: 'Bandung', province: 'Jawa Barat', postalCode: '40111' };
  const checked = async () => {
    await waitFor(() => expect(answered).toHaveBeenCalled());
    // The answer still has to reach the form.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
  };

  it.each([
    ['the map knows no such place', null],
    ['the place has no code', undefined],
    ['the codes match', '40111'],
  ])('says nothing when %s', async (_when, found) => {
    serve([], found);
    open(typed);
    await checked();
    expect(screen.queryByText(/Kode pos tidak cocok/)).not.toBeInTheDocument();
  });

  it('warns about a different code', async () => {
    serve([], '12190');
    open(typed);
    await checked();
    expect(screen.getByText(/Kode pos tidak cocok/)).toBeInTheDocument();
  });
});

describe('the address search', () => {
  it('stays closed after a suggestion was chosen', async () => {
    let searches = 0;
    server.use(
      http.post('*/api/geocode/search', () => {
        searches += 1;
        return HttpResponse.json([
          {
            place_id: 1,
            display_name: 'Cibadak, Kabupaten Sukabumi, Jawa Barat',
            address: { village: 'Cibadak', county: 'Kabupaten Sukabumi', state: 'Jawa Barat' },
          },
        ]);
      }),
    );
    open();
    await user.type(document.querySelector<HTMLInputElement>('input[id$="-location"]')!, 'cibadak');
    await user.click(await screen.findByRole('button', { name: /Cibadak, Kabupaten/ }));
    // The courier's destination is the kabupaten, not the village.
    expect(field('Kota')).toHaveValue('Kabupaten Sukabumi');

    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(searches).toBe(1);
    expect(screen.queryByRole('button', { name: /Cibadak, Kabupaten/ })).not.toBeInTheDocument();
  });
});
