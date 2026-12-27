import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider } from '@/components/ThemeProvider';
import { localStore } from '@/shared/lib/browser-storage';

describe('a browser that denies storage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('still shows the shop', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access is denied', 'SecurityError');
    });
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    render(<ThemeProvider>toko</ThemeProvider>);
    localStore.set('theme', 'dark');

    expect(screen.getByText('toko')).toBeInTheDocument();
    expect(localStore.get('theme')).toBeNull();
    vi.unstubAllGlobals();
  });
});
