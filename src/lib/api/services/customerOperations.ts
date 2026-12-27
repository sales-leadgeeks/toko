import { apiClient } from '../apiClient';

import { idempotencyHeaders } from '@/shared/lib/idempotency';

export type ReturnStatus =
  | 'REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RECEIVED'
  | 'REFUNDED'
  | 'CANCELLED';
export type TicketStatus = 'OPEN' | 'PENDING_CUSTOMER' | 'PENDING_AGENT' | 'RESOLVED' | 'CLOSED';

export interface CustomerReturn {
  id: string;
  orderId: string;
  userId?: string;
  status: ReturnStatus;
  reason: string;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
}

/** The refund of a return as staff see it; amounts are whole rupiah. */
export interface AdminReturnRefund {
  id: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | (string & {});
  amount: number;
  providerRef: string;
  /** Only `true` means the refund is finished on both sides. */
  settled: boolean;
  createdAt: string;
  providerStatus?: string | null;
  attempt: number;
}

export interface AdminReturn extends CustomerReturn {
  /** `null` until a refund was tried. */
  refund?: AdminReturnRefund | null;
}

export interface SupportTicket {
  id: string;
  subject: string;
  status: TicketStatus;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  orderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  authorId: string;
  authorType: 'customer' | 'agent';
  message: string;
  createdAt: string;
}

export const customerOperationsApi = {
  async listReturns(): Promise<CustomerReturn[]> {
    const response = await apiClient<{ data: CustomerReturn[] }>('/returns', {
      requiresAuth: true,
    });
    return response.data ?? [];
  },
  /** `idempotencyKey` is sent as `Idempotency-Key`; reuse it when retrying the same request. */
  async createReturn(
    orderId: string,
    reason: string,
    notes?: string,
    options: { idempotencyKey?: string } = {},
  ): Promise<CustomerReturn> {
    const response = await apiClient<{ data: CustomerReturn }>(
      `/orders/${encodeURIComponent(orderId)}/returns`,
      {
        method: 'POST',
        requiresAuth: true,
        body: JSON.stringify({ reason, notes }),
        headers: idempotencyHeaders(options.idempotencyKey),
      },
    );
    return response.data;
  },
  async listTickets(): Promise<SupportTicket[]> {
    const response = await apiClient<{ data: SupportTicket[] }>('/support/tickets', {
      requiresAuth: true,
    });
    return response.data ?? [];
  },
  async listTicketMessages(ticketId: string): Promise<SupportMessage[]> {
    const response = await apiClient<{ data: SupportMessage[] }>(
      `/support/tickets/${encodeURIComponent(ticketId)}/messages`,
      { requiresAuth: true },
    );
    return response.data ?? [];
  },
  async createTicket(subject: string, message: string, orderId?: string): Promise<SupportTicket> {
    const response = await apiClient<{ data: SupportTicket }>('/support/tickets', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify({ subject, message, orderId: orderId || undefined }),
    });
    return response.data;
  },
  async sendTicketMessage(ticketId: string, message: string) {
    return apiClient(`/support/tickets/${encodeURIComponent(ticketId)}/messages`, {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify({ message }),
    });
  },
};

export const adminOperationsApi = {
  async listReturns(): Promise<AdminReturn[]> {
    const response = await apiClient<{ data: AdminReturn[] | null }>('/admin/returns', {
      requiresAuth: true,
    });
    return response.data ?? [];
  },
  async updateReturn(id: string, status: ReturnStatus) {
    const response = await apiClient<{ data: CustomerReturn }>(
      `/admin/returns/${encodeURIComponent(id)}`,
      { method: 'PATCH', requiresAuth: true, body: JSON.stringify({ status }) },
    );
    return response.data;
  },
  /** Without `amount` everything that can still be refunded is sent back. */
  async refundReturn(id: string, input: { amount?: number; reason?: string } = {}) {
    return apiClient<unknown>(`/admin/returns/${encodeURIComponent(id)}/refund`, {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(input),
    });
  },
  async listTickets(): Promise<SupportTicket[]> {
    const response = await apiClient<{ data: SupportTicket[] }>('/admin/support/tickets', {
      requiresAuth: true,
    });
    return response.data ?? [];
  },
  async listTicketMessages(ticketId: string): Promise<SupportMessage[]> {
    const response = await apiClient<{ data: SupportMessage[] }>(
      `/admin/support/tickets/${encodeURIComponent(ticketId)}/messages`,
      { requiresAuth: true },
    );
    return response.data ?? [];
  },
  async updateTicket(id: string, status: TicketStatus) {
    const response = await apiClient<{ data: SupportTicket }>(
      `/admin/support/tickets/${encodeURIComponent(id)}`,
      { method: 'PATCH', requiresAuth: true, body: JSON.stringify({ status }) },
    );
    return response.data;
  },
  async sendTicketMessage(id: string, message: string) {
    return apiClient(`/admin/support/tickets/${encodeURIComponent(id)}/messages`, {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify({ message }),
    });
  },
};
