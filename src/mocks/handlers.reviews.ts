import { http } from 'msw';

import { resolveReviews } from './resolvers/reviews';
import { apiPath, resolveWith } from './utils';

export const reviewsHandlers = [
  http.all(apiPath('/products/:productId/reviews'), ({ request }) =>
    resolveWith(resolveReviews, request),
  ),
  http.get(apiPath('/products/:productId/reviews/stats'), ({ request }) =>
    resolveWith(resolveReviews, request),
  ),
  http.post(apiPath('/products/:productId/reviews/:reviewId/vote'), ({ request }) =>
    resolveWith(resolveReviews, request),
  ),
];
