import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import HealthPage from '@/app/(storefront)/health/page';

const { serverApiGet } = vi.hoisted(() => ({ serverApiGet: vi.fn() }));
vi.mock('@/lib/api/server', () => ({ serverApiGet }));
vi.mock('@/shared/config/isMock', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/config/isMock')>()),
  isMock: () => false,
}));

describe('health page', () => {
  it('does not tell visitors why the API is unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    serverApiGet.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
    const { container } = render(await HealthPage());

    expect(screen.getByRole('status')).toHaveTextContent('Gagal menghubungi backend.');
    expect(container).not.toHaveTextContent('10.0.0.5');
  });

  it('reports a healthy API', async () => {
    serverApiGet.mockResolvedValue({ data: [] });
    render(await HealthPage());
    expect(screen.getByRole('status')).toHaveTextContent('Konektivitas backend sehat.');
  });
});
