import { notFound } from 'next/navigation'
import { ProfileRequiredState } from '@/entities/language-profile'
import { getLanguageOptions } from '@/entities/language-profile/server'
import { MISSING_PARTNER, getPartner } from '@/entities/partner/server'
import { PartnerProfile, PartnerSendRequest } from '@/widgets/partners'
import { LoadFailedState } from './load-failed-state'
import { PartnerProfileLayout } from './partner-profile-layout'

export async function PartnerPage({ userId }: { userId: string }) {
  const result = await getPartner(userId)

  if (!result.ok) {
    return (
      <PartnerProfileLayout title='Partner profile'>
        <LoadFailedState
          error={result.error}
          title='Couldn’t load this profile'
        />
      </PartnerProfileLayout>
    )
  }

  const { partner, missing } = result.data
  if (missing === MISSING_PARTNER.NOT_FOUND) notFound()

  return (
    <PartnerProfileLayout title={partner ? undefined : 'Partner profile'}>
      {partner ? (
        <PartnerProfile
          partner={partner}
          languages={getLanguageOptions()}
          sendAction={<PartnerSendRequest profile={partner.profile} />}
        />
      ) : (
        <ProfileRequiredState />
      )}
    </PartnerProfileLayout>
  )
}
