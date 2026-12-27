import type { OrderDraft } from '@/entities/checkout/api/hooks';
import type { OrderAddress } from '@/entities/orders/schemas';

/** Display lines for the shipping address of an order draft or an order. */
export function formatDraftAddressLines(address: OrderDraft['address'] | OrderAddress): string[] {
  const { receiverName, phone, addressLine1, addressLine2, city, province, postalCode, country } =
    address;
  return [
    `${receiverName} • ${phone}`,
    addressLine1 + (addressLine2 ? `, ${addressLine2}` : ''),
    `${city}, ${province} ${postalCode}`,
    // Every store delivers within Indonesia; only another country is worth a line.
    /^(id|indonesia)$/i.test(country) ? '' : country,
  ].filter(Boolean);
}
