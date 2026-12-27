import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { customerOperationsApi } from '@/lib/api/services/customerOperations';

const supportKeys = {
  all: ['support'] as const,
  tickets: ['support', 'tickets'] as const,
  messages: (ticketId: string) => ['support', 'tickets', ticketId, 'messages'] as const,
};

/** Replies from the store arrive while the page is open (live chat waits for REQ-012). */
const REFRESH_MS = 60_000;

export function useMyTicketsQuery(options: { enabled: boolean }) {
  return useQuery({
    queryKey: supportKeys.tickets,
    queryFn: () => customerOperationsApi.listTickets(),
    refetchInterval: REFRESH_MS,
    ...options,
  });
}

export function useTicketMessagesQuery(ticketId: string, options: { enabled: boolean }) {
  return useQuery({
    queryKey: supportKeys.messages(ticketId),
    queryFn: () => customerOperationsApi.listTicketMessages(ticketId),
    refetchInterval: REFRESH_MS,
    ...options,
  });
}

export function useCreateTicketMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { subject: string; message: string; orderId?: string }) =>
      customerOperationsApi.createTicket(input.subject, input.message, input.orderId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.all }),
  });
}

export function useReplyToTicketMutation(ticketId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (message: string) => customerOperationsApi.sendTicketMessage(ticketId, message),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.all }),
  });
}
