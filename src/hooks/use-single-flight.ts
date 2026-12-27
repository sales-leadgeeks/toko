import type { UseMutationResult } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

/**
 * `mutate` that ignores calls while an earlier one is running. `isPending` only
 * updates on the next render, so a fast double click would otherwise send twice.
 */
export function useSingleFlight<TData, TError, TVariables, TContext>({
  mutate,
}: Pick<UseMutationResult<TData, TError, TVariables, TContext>, 'mutate'>): typeof mutate {
  const busyRef = useRef(false);

  return useCallback<typeof mutate>(
    (variables, options) => {
      if (busyRef.current) return;
      busyRef.current = true;
      mutate(variables, {
        ...options,
        onSettled: (...args) => {
          busyRef.current = false;
          options?.onSettled?.(...args);
        },
      });
    },
    [mutate],
  );
}
