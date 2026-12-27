import { http } from 'msw';

import { resolveLoyalty } from './resolvers/loyalty';
import { apiPath, resolveWith } from './utils';

export const loyaltyHandlers = [
  http.all(apiPath('/loyalty/:action'), ({ request }) => resolveWith(resolveLoyalty, request)),
];
