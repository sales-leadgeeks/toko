'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

type FocusTarget = HTMLElement | null;

function focusElement(element: FocusTarget) {
  if (!element) {
    return;
  }

  const previousTabIndex = element.getAttribute('tabindex');
  if (previousTabIndex === null) {
    element.setAttribute('tabindex', '-1');
  }

  element.focus({ preventScroll: false });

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
 * must not throw the user out of the control they are using.
 */
export function useRouteFocus() {
  const pathname = usePathname();
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    const timeout = window.setTimeout(() => {
      const mainContent = document.getElementById('main-content');
      const heading = mainContent?.querySelector('h1');

      if (mainContent) {
        mainContent.scrollIntoView({ block: 'start' });
      }

      if (heading instanceof HTMLElement) {
        focusElement(heading);
        return;
      }

      focusElement(mainContent ?? document.body);
    }, 0);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [pathname]);
}

export function RouteFocusHandler() {
  useRouteFocus();
  return null;
}
