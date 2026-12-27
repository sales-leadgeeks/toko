import * as React from 'react';

/**
 * Radix gives focus back to a `DialogTrigger` only, so a dialog or sheet opened from state would drop it on
 * `<body>`. Remember what had focus when the dialog opened and return there; when that control is
 * gone (its row was deleted), move to the main content (`#main-content`) instead.
 */
export function useReturnFocus() {
  const opener = React.useRef<HTMLElement | null>(null);

  const rememberOpener = () => {
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
  };

  const returnFocus = (event: Event) => {
    if (event.defaultPrevented || !opener.current) return;
    event.preventDefault();
    if (opener.current.isConnected) opener.current.focus();
    // Another dialog that closed at the same time may already have placed the focus.
    if (document.activeElement === document.body) {
      document.getElementById('main-content')?.focus({ preventScroll: true });
    }
  };

  return { rememberOpener, returnFocus };
}
