import type { MetadataRoute } from 'next';

import { isIndexableDeployment } from '@/shared/config/env';
import { abs, siteUrl } from '@/shared/seo/seo';

export default function robots(): MetadataRoute.Robots {
  if (!isIndexableDeployment()) {
    return {
      rules: {
        userAgent: '*',
        disallow: '/',
      },
      host: siteUrl,
    };
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Private pages also answer `noindex`; this saves crawlers the requests.
      disallow: ['/admin', '/account', '/checkout', '/order', '/api/v1'].flatMap((path) => [
        path,
        `/en${path}`,
      ]),
    },
    sitemap: abs('/sitemap.xml'),
    host: siteUrl,
  };
}
