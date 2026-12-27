'use client';

import { AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '@/components/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface IdleTimeoutWarningProps {
  /** Idle milliseconds before the warning. */
  warningTime?: number;
  /** Idle milliseconds before the user is signed out. */
  logoutTime?: number;
}

const DEFAULT_WARNING_TIME = 28 * 60 * 1000;
const DEFAULT_LOGOUT_TIME = 30 * 60 * 1000;

/** Shared between tabs: working in one keeps the others signed in. */
const ACTIVITY_KEY = 'toko:last-activity';
const ACTIVITY_WRITE_INTERVAL_MS = 10_000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'] as const;

function readSharedActivity(): number {
  try {
    return Number(window.localStorage.getItem(ACTIVITY_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeSharedActivity(time: number) {
  try {
    window.localStorage.setItem(ACTIVITY_KEY, String(time));
  } catch {
    // Storage denied: only this tab counts.
  }
}

/** Warns an idle signed-in user, then signs them out, for people who share a device. */
export function IdleTimeoutWarning({
  warningTime = DEFAULT_WARNING_TIME,
  logoutTime = DEFAULT_LOGOUT_TIME,
}: IdleTimeoutWarningProps) {
  const t = useTranslations('common.idleTimeout');
  const { isAuthenticated, refreshUser, logout } = useAuth();
  /** Seconds left, or null while there is nothing to warn about. */
  const [countdown, setCountdown] = useState<number | null>(null);
  const lastActivityRef = useRef(0);
  const isWarningRef = useRef(false);
  const logoutRef = useRef(logout);
  useEffect(() => {
    logoutRef.current = logout;
  }, [logout]);

  const markActive = (now = Date.now()) => {
    lastActivityRef.current = now;
    writeSharedActivity(now);
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    lastActivityRef.current = Date.now();
    let lastWrite = 0;
    const onActivity = () => {
      // Moving the mouse must not silently dismiss the warning; the buttons do.
      if (isWarningRef.current) return;
      const now = Date.now();
      lastActivityRef.current = now;
      if (now - lastWrite < ACTIVITY_WRITE_INTERVAL_MS) return;
      lastWrite = now;
      writeSharedActivity(now);
    };

    // Compares clock times instead of arming one long timer, so a laptop that wakes up after hours
    // is signed out at once.
    const interval = setInterval(() => {
      const idle = Date.now() - Math.max(lastActivityRef.current, readSharedActivity());
      isWarningRef.current = idle >= warningTime;
      if (idle >= logoutTime) {
        clearInterval(interval);
        void logoutRef.current();
        return;
      }
      setCountdown(isWarningRef.current ? Math.ceil((logoutTime - idle) / 1000) : null);
    }, 1000);
    ACTIVITY_EVENTS.forEach((event) =>
      window.addEventListener(event, onActivity, { passive: true }),
    );

    return () => {
      clearInterval(interval);
      isWarningRef.current = false;
      setCountdown(null);
      ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event, onActivity));
    };
  }, [isAuthenticated, warningTime, logoutTime]);

  if (!isAuthenticated || countdown === null) return null;

  const extend = () => {
    markActive();
    isWarningRef.current = false;
    setCountdown(null);
    void refreshUser();
  };

  const remaining = `${Math.floor(countdown / 60)}:${String(countdown % 60).padStart(2, '0')}`;

  return (
    <Dialog open onOpenChange={(open) => !open && extend()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <AlertCircle className="mx-auto h-12 w-12 text-amber-500" aria-hidden="true" />
          <DialogTitle className="text-center">{t('title')}</DialogTitle>
          <DialogDescription className="text-center">
            {t.rich('description', {
              countdown: remaining,
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-6 flex gap-3">
          <Button variant="outline" className="flex-1" onClick={() => void logout()}>
            {t('logout')}
          </Button>
          <Button className="flex-1" onClick={extend}>
            {t('extend')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
