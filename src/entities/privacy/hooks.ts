import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { privacyApi } from '@/lib/api/services/privacy';
import { changeAccountConsent } from '@/shared/consent/store';
import { saveBlob } from '@/shared/lib/download';

export const privacyKeys = {
  preferences: ['privacy', 'preferences'] as const,
};

export function usePrivacyPreferencesQuery(enabled: boolean) {
  return useQuery({
    queryKey: privacyKeys.preferences,
    queryFn: () => privacyApi.getPreferences(),
    enabled,
  });
}

export function useUpdatePrivacyPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: privacyApi.updatePreferences,
    onSuccess: (saved) => {
      queryClient.setQueryData(privacyKeys.preferences, saved);
      // Takes effect at once and in every tab, not on the next visit.
      changeAccountConsent({
        analytics: saved.analyticsTracking,
        personalization: saved.dataProcessing,
      });
    },
  });
}

/** Downloads the account's data as a JSON file. */
export function useExportData() {
  return useMutation({
    mutationFn: async () => {
      const data = await privacyApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      saveBlob(blob, `toko-data-export-${data.exportedAt.slice(0, 10)}.json`);
    },
  });
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: () => privacyApi.deleteAccount() });
}
