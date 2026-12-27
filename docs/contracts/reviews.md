# Reviews: Frontend Contract

> **Backend page:** [reviews](../../../toko-api/docs/contracts/reviews.md). Where it, `openapi.yaml` and the
> handler (`internal/reviews`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

The adapter is `src/entities/reviews/api.ts`. `{id}` is the product UUID or slug.

| Call                                          | Auth | Client function                                   | Answer                         |
| --------------------------------------------- | ---- | ------------------------------------------------- | ------------------------------ |
| `GET /products/{id}/reviews?page=&limit=`     | No   | `listReviews()`; newest first, 10 by default      | A bare array                   |
| `GET /products/{id}/reviews/stats`            | No   | `getReviewStats()`                                | A bare object                  |
| `POST /products/{id}/reviews`                 | Yes  | `createReview()`: `{ rating, comment }`           | `201` with the bare review     |
| `DELETE /products/{id}/reviews`               | Yes  | `deleteReview()`; deletes the caller's own review | `204`, or `404 NOT_FOUND`      |
| `POST /products/{id}/reviews/{reviewId}/vote` | Yes  | `voteHelpful()`                                   | Hidden in production (REQ-003) |

- A review is `{ id, product_id, user_id, rating, comment, created_at, updated_at, tenant_id }`. `openapi.yaml`
  says `createdAt` and `updatedAt` (REQ-019 in [API_REQUESTS.md](../API_REQUESTS.md)). `comment` is `null` when
  empty, and an empty list is `null`.
- There is no total: the UI pages by `total_reviews` of the statistics. There is no sorting, author name or
  helpful count (REQ-003), and no photos.
- `rating` is a whole number from 1 to 5. A review is public at once.
- A customer has one review per product. A second one is refused with a general error, so the form is replaced by
  a note once there is one.
