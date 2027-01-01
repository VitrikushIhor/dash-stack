import { type ReactNode } from 'react'
import { Card } from '@/shared/ui/core/card'
import { type LanguageOption } from '@/entities/language-profile'
import {
  ACTIVITY_LABELS,
  type Partner,
  PartnerAvatar,
  PartnerMainAction,
} from '@/entities/partner'
import { InterestPills } from './interest-pills'
import { PartnerLanguages } from './partner-languages'

type PartnerProfileProps = {
  partner: Partner
  languages: readonly LanguageOption[]
  sendAction?: ReactNode
}

export function PartnerProfile({
  partner,
  languages,
  sendAction,
}: PartnerProfileProps) {
  const { profile, activity, isMutualMatch } = partner
  const { displayName, about, interests } = profile

  return (
    <Card className='gap-5 p-6 shadow-xs'>
      <div className='flex flex-wrap items-center gap-4'>
        <PartnerAvatar profile={profile} className='size-18 text-2xl' />
        <div className='min-w-0 flex-[1_1_12rem]'>
          <h1 className='text-2xl font-bold tracking-tight wrap-anywhere'>
            {displayName}
          </h1>
          <p className='text-muted-foreground text-sm'>
            {ACTIVITY_LABELS[activity]}
          </p>
        </div>
        <PartnerMainAction partner={partner} sendAction={sendAction} />
      </div>
      <dl className='grid grid-cols-[6rem_1fr] gap-2 text-sm'>
        <PartnerLanguages profile={profile} languages={languages} />
        {interests.length > 0 && (
          <>
            <dt className='text-muted-foreground'>Interests</dt>
            <dd className='flex flex-wrap gap-1.5'>
              <InterestPills interests={interests} />
            </dd>
          </>
        )}
      </dl>
      {about && <p className='wrap-anywhere whitespace-pre-line'>{about}</p>}
      {isMutualMatch && (
        <p className='bg-success/10 text-success-foreground rounded-lg px-3.5 py-3 text-sm font-medium wrap-anywhere'>
          You can help each other: {displayName} speaks the language you learn,
          and learns yours.
        </p>
      )}
    </Card>
  )
}
