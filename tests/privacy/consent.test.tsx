import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';

import { CookieConsentBanner } from '@/components/CookieConsentBanner';
import {
  __resetConsentForTests,
  consentStatus,
  openConsentDialog,
  saveConsentChoices,
  setAccountConsent,
} from '@/shared/consent/store';

beforeEach(() => {
  localStorage.clear();
  __resetConsentForTests();
});

describe('consent rules', () => {
  it('allows nothing before the visitor decides', () => {
    setAccountConsent({ analytics: true, personalization: true });
    expect(consentStatus('analytics')).toBe('refused');
    expect(consentStatus('personalization')).toBe('refused');
  });

  it.each([
    // browser, account, result
    [true, true, 'granted'],
    [true, false, 'refused'],
    [false, true, 'refused'],
    [false, false, 'refused'],
    [true, null, 'granted'],
    [true, undefined, 'pending'],
  ] as const)('browser %s and account %s: %s', (browser, account, expected) => {
    saveConsentChoices({ analytics: browser, personalization: false });
    setAccountConsent(
      typeof account === 'boolean' ? { analytics: account, personalization: true } : account,
    );
    expect(consentStatus('analytics')).toBe(expected);
  });

  it('does not read the old "preferences" cookie choice as personalisation', () => {
    localStorage.setItem('toko-cookie-consent', 'true');
    localStorage.setItem(
      'toko-cookie-preferences',
      JSON.stringify({ necessary: true, analytics: true, marketing: true, preferences: true }),
    );
    setAccountConsent(null);
    expect(consentStatus('analytics')).toBe('granted');
    expect(consentStatus('personalization')).toBe('refused');
  });

  it('follows a choice made in another tab', () => {
    render(<CookieConsentBanner />);
    saveConsentChoices({ analytics: true, personalization: true });
    setAccountConsent(null);
    localStorage.setItem('toko-cookie-preferences', '{"analytics":false}');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'toko-cookie-preferences' }));
    });
    expect(consentStatus('analytics')).toBe('refused');
  });
});

describe('cookie banner', () => {
  it('renders nothing on the server, where the answer is unknown', () => {
    expect(renderToString(<CookieConsentBanner />)).not.toMatch(/<button|role="dialog"/);
  });

  it('asks once, and refusing takes one click', async () => {
    setAccountConsent(null);
    const { unmount } = render(<CookieConsentBanner />);
    await userEvent.click(screen.getByRole('button', { name: 'Tolak Semua' }));

    expect(consentStatus('analytics')).toBe('refused');
    expect(screen.queryByText('Kami menghargai privasi Anda')).not.toBeInTheDocument();
    unmount();
    __resetConsentForTests();
    render(<CookieConsentBanner />);
    expect(screen.queryByText('Kami menghargai privasi Anda')).not.toBeInTheDocument();
  });

  it('saves a choice per category and says when the account overrules it', async () => {
    setAccountConsent({ analytics: false, personalization: true });
    render(<CookieConsentBanner />);
    act(() => openConsentDialog());

    expect(screen.getByRole('switch', { name: 'Wajib' })).toBeDisabled();
    expect(screen.getByText(/Tetap nonaktif karena/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Personalisasi' }));
    await userEvent.click(screen.getByRole('button', { name: 'Simpan Preferensi' }));

    expect(consentStatus('personalization')).toBe('granted');
    expect(consentStatus('analytics')).toBe('refused');
  });
});
