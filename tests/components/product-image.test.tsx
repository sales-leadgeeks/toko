import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ProductImage } from '@/components/product-image';

describe('ProductImage', () => {
  it('replaces a photo that cannot be loaded and tries again when the photo changes', () => {
    const { container, rerender } = render(
      <ProductImage src="/a.png" alt="Kaos hitam" width={80} height={80} />,
    );
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Kaos hitam' })).toHaveStyle({ width: '80px' });

    rerender(<ProductImage src="/b.png" alt="Kaos hitam" width={80} height={80} />);
    expect(container.querySelector('img')).not.toBeNull();
  });
});
