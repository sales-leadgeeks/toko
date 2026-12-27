/**
 * Replacement for `@/components/providers/AuthProvider` in admin page tests:
 *
 *   vi.mock('@/components/providers/AuthProvider', async () =>
 *     (await import('../utils/admin-auth')).authProviderMock,
 *   );
 *
 * The signed-in user holds exactly the permissions the API grants a role; `signInAs` changes it.
 */
import { vi } from 'vitest';

import type { StaffRole } from '@/entities/admin/types/staff';
import type { User } from '@/lib/api/types';
import { permissionsFor } from '@/mocks/resolvers/staff';

export function staffUser(role: StaffRole | 'customer', { platformAdmin = false } = {}): User {
  return {
    id: 'user-1',
    name: 'Sari',
    email: 'sari@toko.test',
    createdAt: '2026-01-01T00:00:00Z',
    roles: [platformAdmin ? 'admin' : 'customer'],
    role,
    permissions: permissionsFor(role),
  };
}

export const session = {
  user: staffUser('owner', { platformAdmin: true }),
  refreshUser: vi.fn(async () => undefined),
};

export function signInAs(role: StaffRole | 'customer', options?: { platformAdmin?: boolean }) {
  session.user = staffUser(role, options);
}

export const authProviderMock = {
  useAuth: () => ({
    isLoading: false,
    isAuthenticated: true,
    user: session.user,
    refreshUser: session.refreshUser,
  }),
};
