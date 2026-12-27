'use client';

import { useTranslations } from 'next-intl';

import { useAuth } from '@/components/providers/AuthProvider';
import { SignInRequired } from '@/components/sign-in-required';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { AddressBook } from '@/entities/address/ui/AddressBook';
import { AddressListSkeleton } from '@/shared/ui/skeletons/AddressListSkeleton';

export default function AccountAddressesPage() {
  const t = useTranslations('account');
  const { user, isLoading } = useAuth();

  if (isLoading) return <AddressListSkeleton />;
  if (!user) {
    return (
      <SignInRequired title={t('addresses.title')} description={t('addresses.guestDescription')} />
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t('breadcrumb.home'), href: '/' },
          { label: t('breadcrumb.account'), href: '/account' },
          { label: t('addresses.title') },
        ]}
      />
      <div>
        <h1 className="text-2xl font-bold">{t('addresses.title')}</h1>
        <p className="text-muted-foreground">{t('addresses.description')}</p>
      </div>
      <AddressBook userIdOrGuestId={user.id} context="account" hideHeading />
    </div>
  );
}
