import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KeyboardShortcuts } from '@/components/keyboard-shortcuts';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

function setup() {
  render(
    <>
      <input aria-label="Cari" data-search-input="" />
      <textarea aria-label="Catatan" />
      <KeyboardShortcuts />
    </>,
  );
  return userEvent.setup();
}

beforeEach(() => push.mockReset());

describe('keyboard shortcuts', () => {
  it('goes to a page with G and a letter', async () => {
    const user = setup();
    await user.keyboard('go');
    expect(push).toHaveBeenCalledWith('/account/orders');
  });

  it('focuses the search field', async () => {
    const user = setup();
    await user.keyboard('{Control>}k{/Control}');
    expect(screen.getByLabelText('Cari')).toHaveFocus();
  });

  it('opens and closes the help', async () => {
    const user = setup();
    await user.keyboard('?');
    expect(await screen.findByRole('dialog', { name: 'Pintasan Keyboard' })).toHaveTextContent(
      'G lalu O',
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays out of the way while typing', async () => {
    const user = setup();
    await user.type(screen.getByLabelText('Catatan'), 'gh?');
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Catatan')).toHaveValue('gh?');
  });
});
