# Profile and Addresses: Frontend Contract

> **Backend page:** [user](../../../toko-api/docs/contracts/user.md). Where it, `openapi.yaml` and the handlers
> (`internal/user`, `internal/auth`) differ, this page describes the handlers.

> **Last Updated:** 2026-12-27

Every call needs a signed-in customer. Payloads are `User` and `Address` in `openapi.yaml`.

| Call                              | Client function                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------- |
| `PATCH /users/me`                 | `authApi.updateProfile()`, through `useAuth().updateProfile()`                               |
| `GET /users/me/addresses`         | `addressApi.getAddresses()`, `useAddressListQuery()`                                         |
| `POST /users/me/addresses`        | `addressApi.createAddress()`, `useCreateAddressMutation()`                                   |
| `PATCH /users/me/addresses/{id}`  | `addressApi.updateAddress()`, `useUpdateAddressMutation()`, `useSetDefaultAddressMutation()` |
| `DELETE /users/me/addresses/{id}` | `addressApi.deleteAddress()`, `useDeleteAddressMutation()`; `204`                            |

The address service is `src/lib/api/services/address.ts`, the hooks are in `src/entities/address/hooks/`.
Preferences, data export and account deletion are in [privacy.md](privacy.md).

## Rules

- Both updates change only the fields that are sent. An empty text clears an optional field (`phone` of the
  profile, `addressLine2`, `label`); an empty required one answers `400 VALIDATION_ERROR`.
- A new address needs `receiverName`, `phone` and `addressLine1`. An update also refuses an empty `city` or
  `postalCode`. The checks of phone number, province,
  city and postal code are the client's (`src/entities/address`).
- Setting `isDefault` moves the mark from the previous default. The default address can be deleted; no other
  one takes its place.
- Optional fields without a value are left out of the answer.
- `PATCH /users/me` does not send `role` and `permissions`; the client keeps the ones it has.
- Addresses of guests stay in the browser (`src/entities/address/storage.ts`).
