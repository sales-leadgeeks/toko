import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider, ThemeSelector } from '@/components/ThemeProvider';

let systemListener: ((event: { matches: boolean }) => void) | undefined;

function stubSystem(isDark: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: isDark,
    addEventListener: (_: string, listener: typeof systemListener) => (systemListener = listener),
    removeEventListener: () => (systemListener = undefined),
  }));
}

const show = () =>
  render(
    <ThemeProvider>
      <ThemeSelector />
    </ThemeProvider>,
  );
const classes = () => document.documentElement.classList;

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
  stubSystem(false);
});

describe('theme', () => {
  it('follows the system, also when it changes', async () => {
    stubSystem(true);
    show();
    expect(classes()).toContain('dark');
    systemListener?.({ matches: false });
    expect(classes()).toContain('light');
    expect(classes()).not.toContain('dark');
  });

  it('remembers the chosen theme and contrast', async () => {
    const user = userEvent.setup();
    const { unmount } = show();
    await user.click(screen.getByRole('button', { name: 'Tampilan' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Gelap' }));
    await user.click(screen.getByRole('button', { name: 'Tampilan' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Kontras Tinggi' }));
    expect(classes()).toContain('dark');
    expect(classes()).toContain('high-contrast');

    unmount();
    document.documentElement.className = '';
    show();
    expect(classes()).toContain('dark');
    expect(classes()).toContain('high-contrast');
  });
});
