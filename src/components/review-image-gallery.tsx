import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { safeHttpUrl } from '@/shared/lib/safe-url';

interface ReviewImageProps {
  src: string;
  alt?: string;
  className?: string;
}

function ReviewImage({ src, alt, className }: ReviewImageProps) {
  const t = useTranslations('product.reviews.item');
  return (
    // eslint-disable-next-line @next/next/no-img-element -- review images are not resized; the CSP limits them to the configured image hosts
    <img
      src={safeHttpUrl(src)}
      alt={alt || t('imageAlt')}
      className={cn('rounded-lg object-cover', className)}
      loading="lazy"
    />
  );
}

interface ReviewImageGalleryProps {
  images: string[];
  className?: string;
}

export function ReviewImageGallery({ images, className }: ReviewImageGalleryProps) {
  if (images.length === 0) return null;

  return (
    <div className={cn('grid gap-2 mt-3', className)}>
      {images.length === 1 && (
        <div className="aspect-video overflow-hidden rounded-lg">
          <ReviewImage src={images[0]} className="h-full w-full" />
        </div>
      )}
      {images.length === 2 && (
        <div className="grid grid-cols-2 gap-2">
          {images.map((src, index) => (
            <div key={index} className="aspect-square overflow-hidden rounded-lg">
              <ReviewImage src={src} className="h-full w-full" />
            </div>
          ))}
        </div>
      )}
      {images.length >= 3 && (
        <div className="grid grid-cols-3 gap-2">
          {images.slice(0, 3).map((src, index) => (
            <div key={index} className="aspect-square overflow-hidden rounded-lg">
              <ReviewImage src={src} className="h-full w-full" />
            </div>
          ))}
          {images.length > 3 && (
            <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 font-semibold text-white">
                +{images.length - 3}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
