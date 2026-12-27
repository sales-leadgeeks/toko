import { http } from 'msw';

import { resolveQa } from './resolvers/qa';
import { apiPath, resolveWith } from './utils';

export const qaHandlers = [
  http.all(apiPath('/products/:productId/questions'), ({ request }) =>
    resolveWith(resolveQa, request),
  ),
  http.post(apiPath('/products/:productId/questions/:questionId/:action'), ({ request }) =>
    resolveWith(resolveQa, request),
  ),
];
