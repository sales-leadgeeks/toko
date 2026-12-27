'use client';

import { useEffect, useRef } from 'react';

import { stripLocalePrefix } from '@/i18n/config';
import { useAppPathname } from '@/i18n/use-app-pathname';

type FocusTarget = HTMLElement | null;

/** How long a linked section such as `#reviews` may take to appear. */
const HASH_TARGET_MS = 5_000;

function readHash(): string {
  const hash = window.location.hash.slice(1);
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash;
  }
}

function focusElement(element: FocusTarget, preventScroll = false) {
  if (!element) {
    return;
  }

  const previousTabIndex = element.getAttribute('tabindex');
  if (previousTabIndex === null) {
    element.setAttribute('tabindex', '-1');
  }

  element.focus({ preventScroll });

  if (previousTabIndex === null) {
    element.addEventListener(
      'blur',
      () => {
        element.removeAttribute('tabindex');
      },
      { once: true },
    );
  }
}

/**
 * Moves focus to the new page's heading after a navigation, so keyboard and screen-reader users
 * start there. Search params are left out on purpose: picking a filter or a page of results
 * must not throw the user out of the control they are using. A link to a section (`#reviews`) leads
 * to that section.
 */
export function useRouteFocus() {
  const pathname = useAppPathname();
  // The first page keeps the browser's own focus order, which starts at the skip link.
  const focusedPathRef = useRef(pathname);
  // Back and forward return to where the visitor was on that page, which the browser restores.
  const isHistoryMoveRef = useRef(false);
  useEffect(() => {
    const onPopState = () => {
      // Going back between filters of one page changes no page.
      isHistoryMoveRef.current =
        stripLocalePrefix(window.location.pathname) !== focusedPathRef.current;
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (focusedPathRef.current === pathname) return;
    focusedPathRef.current = pathname;
    const isHistoryMove = isHistoryMoveRef.current;
    isHistoryMoveRef.current = false;

    const target = readHash();
    let search: number | undefined;
    const timeout = window.setTimeout(() => {
      if (target && !isHistoryMove) {
        // The section can still be loading. Give up when it does not come.
        const giveUpAt = Date.now() + HASH_TARGET_MS;
        const focusTarget = () => {
          const element = document.getElementById(target);
          if (element) focusElement(element);
          if (element || Date.now() > giveUpAt) window.clearInterval(search);
          return element !== null;
        };
        if (focusTarget()) return;
        search = window.setInterval(focusTarget, 100);
      }

      const mainContent = document.getElementById('main-content');
      const heading = mainContent?.querySelector('h1');

      if (mainContent && !isHistoryMove) {
        mainContent.scrollIntoView({ block: 'start' });
      }

      if (heading instanceof HTMLElement) {
        focusElement(heading, isHistoryMove);
        return;
      }

      focusElement(mainContent ?? document.body, isHistoryMove);
    }, 0);

    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(search);
    };
  }, [pathname]);
}

export function RouteFocusHandler() {
  useRouteFocus();
  return null;
}
