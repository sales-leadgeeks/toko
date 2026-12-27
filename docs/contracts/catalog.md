# Catalog: Frontend Contract

> **Backend page:** [catalog](../../../toko-api/docs/contracts/catalog.md). Where it, `openapi.yaml` and the
> handlers (`internal/catalog`, `internal/recommendations`) differ, this page describes the handlers.

> **Last Updated:** 2026-12-27

Public. The browser uses `catalogApi` (`src/lib/api/services/catalog.ts`) through the hooks in
`src/entities/catalog/hooks.ts`; Server Components use the same functions as `serverCatalogApi`. Answers go
through `mapApiProductToProduct()` (`src/lib/api/mappers/product.ts`).

| Call                                            | Client function                    | Path         |
| ----------------------------------------------- | ---------------------------------- | ------------ |
| `GET /categories`                               | `getCategories()`                  |              |
| `GET /brands`                                   | `getBrands()`                      |              |
| `GET /products`                                 | `getProducts(filters)`             |              |
| `GET /products/{slug}`                          | `getProduct()`                     | slug only    |
| `GET /products/{slug}/related`                  | `getRelatedProducts()`             | slug only    |
| `GET /products/{id}/frequently-bought-together` | `getFrequentlyBoughtTogether()`    | UUID or slug |
| `GET /products/{id}/also-viewed`                | `getCustomersAlsoViewed()`         | UUID or slug |
| `GET /recommendations/personalized?limit=`      | `getPersonalizedRecommendations()` |              |
| `GET /recommendations/trending?limit=`          | `getTrendingProducts()`            |              |

## Filters of `GET /products`

- `q` (up to 200 characters), `category` and `brand` (one slug each), `minPrice`, `maxPrice`, `inStock`,
  `page`, `limit` (20 by default, 100 at most), `include=facets`.
- `sort`: `price:asc`, `price:desc`, `title:asc`, `title:desc`, `popularity:desc`, `rating:desc`. Any other
  value gives the default order without an error.
- An invalid filter answers `400 BAD_REQUEST` with its name in `details.field`.
- With `q` the answer has `meta.searchMode` and, when there is something to suggest, `meta.suggestions`.

## Differences from `openapi.yaml`

- The last four endpoints send only `id`, `title`, `slug`, `price`, `thumbnail`, `rating` and
  `inStock` (REQ-029 in [API_REQUESTS.md](../API_REQUESTS.md)). For an unknown product
  `frequently-bought-together` and `also-viewed` answer an empty list, not `404`.
- `badges` is `null` for a product without any.

## Rules

- `compareAt` is the price before a discount. Optional fields without a value are left out.
- A product has either no variants or its own list of them. Customers buy a variant, at the variant's price.
- `attributes` of a variant is a free JSON object. A variant has no name; the client builds one.
- `inStock` is set by staff, or follows the stock of the variants. A `stock` of 0 next to `inStock: true`
  means that the number is not known.
- `rating` 0 means that nobody has reviewed the product.
- An unknown slug answers `404 NOT_FOUND`, which shows the "not found" page.
- Draft and archived products are not listed.
