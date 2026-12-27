import { CheckoutHeader } from './CheckoutSections';

import { CheckoutSkeleton } from '@/shared/ui/skeletons/CheckoutSkeleton';

/** The real heading above placeholders, so nothing above them moves when the page is ready. */
export function CheckoutPageSkeleton() {
  return (
    <div className="space-y-6">
      <CheckoutHeader />
      <CheckoutSkeleton />
    </div>
  );
}
