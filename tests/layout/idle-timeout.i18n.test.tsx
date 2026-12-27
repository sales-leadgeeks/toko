import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { IdleTimeoutWarning } from '@/components/IdleTimeoutWarning';

const auth = vi.hoisted(() => ({ isAuthenticated: true, refreshUser: vi.fn(), logout: vi.fn() }));
vi.mock('@/components/providers/AuthProvider', () => ({ useAuth: () => auth }));

describe('IdleTimeoutWarning copy', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function showWarning() {
    act(() => {
      vi.advanceTimersByTime(1000);
    });
  }

  it('renders the Indonesian warning with the countdown in bold', () => {
    render(<IdleTimeoutWarning warningTime={1000} logoutTime={61_000} />);
    showWarning();

    expect(screen.getByRole('heading', { name: 'Sesi akan berakhir' })).toBeInTheDocument();
    const countdown = screen.getByText('1:00');
    expect(countdown.tagName).toBe('STRONG');
    expect(countdown.parentElement).toHaveTextContent(
      'Anda tidak aktif selama beberapa menit. Sesi Anda akan berakhir dalam 1:00. Klik “Lanjutkan” untuk tetap masuk.',
    );
    expect(screen.getByRole('button', { name: 'Lanjutkan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keluar' })).toBeInTheDocument();
  });

  it('renders English under the en locale', () => {
    renderWithIntl(<IdleTimeoutWarning warningTime={1000} logoutTime={61_000} />, {
      locale: 'en',
    });
    showWarning();

    expect(
      screen.getByRole('heading', { name: 'Your session is about to expire' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1:00').tagName).toBe('STRONG');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });
});

describe('IdleTimeoutWarning behaviour', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    render(<IdleTimeoutWarning warningTime={10_000} logoutTime={20_000} />);
  });

  afterEach(() => vi.useRealTimers());

  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('signs the user out when the countdown ends', () => {
    advance(19_000);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(auth.logout).not.toHaveBeenCalled();
    advance(1_000);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });

  it('starts over after activity, here or in another tab', () => {
    advance(9_000);
    act(() => void window.dispatchEvent(new Event('keydown')));
    advance(9_000);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    advance(3_000);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    localStorage.setItem('toko:last-activity', String(Date.now()));
    advance(1_000);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays signed in on request, and signs out on request', () => {
    advance(12_000);
    act(() => screen.getByRole('button', { name: 'Lanjutkan' }).click());
    expect(auth.refreshUser).toHaveBeenCalled();
    advance(9_000);
    expect(auth.logout).not.toHaveBeenCalled();
    advance(3_000);
    act(() => screen.getByRole('button', { name: 'Keluar' }).click());
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
