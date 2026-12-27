import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';

describe('Sheet', () => {
  it('is named by its own title', () => {
    renderWithIntl(
      <Sheet open>
        <SheetContent>
          <SheetTitle>Tambah alamat</SheetTitle>
        </SheetContent>
      </Sheet>,
    );
    expect(screen.getByRole('dialog', { name: 'Tambah alamat' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading')).toHaveLength(1);
  });

  it('still has a name when it has no title', () => {
    renderWithIntl(
      <Sheet open>
        <SheetContent>Isi</SheetContent>
      </Sheet>,
    );
    expect(screen.getByRole('dialog')).toHaveAccessibleName();
  });
});
