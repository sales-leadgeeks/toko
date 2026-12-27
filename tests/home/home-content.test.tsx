import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HomeContent } from '@/components/home-content';
import { setAccessToken } from '@/lib/api/apiClient';
import { SIGNED_IN_COOKIE } from '@/lib/api/session-cookie';

const { auth } = vi.hoisted(() => ({ auth: { isAuthenticated: false, isLoading: true } }));

vi.mock('@/components/providers/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('@/components/user-home', () => ({ UserHome: () => <p>Personal home</p> }));

const show = (expectUser: boolean) =>
  render(<HomeContent landing={<p>Landing page</p>} expectUser={expectUser} />);

describe('home page', () => {
  beforeEach(() => Object.assign(auth, { isAuthenticated: false, isLoading: true }));

  it('shows a first-time visitor the landing page at once', () => {
    show(false);
    expect(screen.getByText('Landing page')).toBeInTheDocument();
  });

  it('does not flash the landing page at a returning customer', async () => {
    const { rerender } = show(true);
    expect(screen.queryByText('Landing page')).not.toBeInTheDocument();

    Object.assign(auth, { isAuthenticated: true, isLoading: false });
    rerender(<HomeContent landing={<p>Landing page</p>} expectUser />);
    expect(await screen.findByText('Personal home')).toBeInTheDocument();
  });

  it('falls back to the landing page when the session turns out to be over', () => {
    Object.assign(auth, { isLoading: false });
    show(true);
    expect(screen.getByText('Landing page')).toBeInTheDocument();
  });

  it('remembers in a cookie only that this browser is signed in', () => {
    setAccessToken('secret-token');
    expect(document.cookie).toContain(`${SIGNED_IN_COOKIE}=1`);
    expect(document.cookie).not.toContain('secret-token');

    setAccessToken(null);
    expect(document.cookie).not.toContain(SIGNED_IN_COOKIE);
  });
});
