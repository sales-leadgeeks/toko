'use client';

import { ImageOff } from 'lucide-react';
import Image, { type ImageProps } from 'next/image';
import { useCallback, useState } from 'react';

import { cn } from '@/lib/utils';

type ProductImageProps = Omit<ImageProps, 'onError' | 'src'> & { src: string };

/**
 * `next/image` for photos the store does not control (merchant uploads, supplier hosts). One that
 * cannot be loaded becomes a quiet placeholder with the same size and name instead of a broken icon.
 */
export function ProductImage({ src, alt, className, ...props }: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string>();

  // The server's HTML can fail to load its image before React listens for the error.
  const checkOnMount = useCallback(
    (image: HTMLImageElement | null) => {
      if (image?.complete && image.naturalWidth === 0 && image.currentSrc) setFailedSrc(src);
    },
    [src],
  );

  if (failedSrc === src) {
    return (
      <span
        {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
        className={cn(
          'grid place-items-center bg-muted text-muted-foreground/60',
          props.fill && 'absolute inset-0',
        )}
        style={props.fill ? undefined : { width: props.width, height: props.height }}
      >
        <ImageOff className="h-1/3 max-h-10 w-1/3 max-w-10" aria-hidden="true" />
      </span>
    );
  }

  return (
    <Image
      {...props}
      ref={checkOnMount}
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
