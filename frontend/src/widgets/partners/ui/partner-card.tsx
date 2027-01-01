import { type ReactNode } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/shared/ui/core/card'
import { Pill } from '@/shared/ui/pill'
import { type LanguageOption } from '@/entities/language-profile'
import {
  ACTIVITY_LABELS,
  type Partner,
  PartnerAvatar,
  PartnerMainAction,
} from '@/entities/partner'
import { InterestPills } from './interest-pills'
import { PartnerLanguages } from './partner-languages'

type PartnerCardProps = {
  partner: Partner
  languages: readonly LanguageOption[]
  sendAction?: ReactNode
}

export function PartnerCard({
  partner,
  languages,
  sendAction,
}: PartnerCardProps) {
  const { profile, activity, isMutualMatch } = partner

  return (
    <Card className='relative h-full gap-0 py-0 shadow-none'>
      <CardHeader className='grid-cols-[auto_1fr] grid-rows-1 items-center gap-3 p-5 pb-0'>
        <PartnerAvatar profile={profile} />
        <div className='min-w-0'>
          <h2 className='text-lg leading-6 font-semibold wrap-anywhere'>
            {/* The link covers the card; the action in the footer stays above it. */}
            <Link
              href={ROUTES.partner(profile.userId)}
              className='after:focus-visible:ring-ring outline-none after:absolute after:inset-0 after:rounded-xl hover:underline after:focus-visible:ring-2'
            >
              {profile.displayName}
            </Link>
          </h2>
          <p className='text-muted-foreground text-sm'>
            {ACTIVITY_LABELS[activity]}
          </p>
        </div>
      </CardHeader>
      <CardContent className='flex flex-1 flex-col gap-3.5 px-5 pt-3.5 pb-4'>
        <dl className='grid grid-cols-[4rem_1fr] gap-x-2 gap-y-1 text-sm'>
          <PartnerLanguages profile={profile} languages={languages} />
        </dl>
        <p className='line-clamp-3 flex-1 text-sm wrap-anywhere whitespace-pre-line empty:hidden'>
          {profile.about}
        </p>
        <div className='mt-auto flex flex-wrap gap-1.5 empty:hidden'>
          <InterestPills interests={profile.interests} />
          {isMutualMatch && (
            <Pill className='bg-success/10 text-success-foreground py-1'>
              You can help each other
            </Pill>
          )}
        </div>
      </CardContent>
      <CardFooter className='relative flex-col items-stretch border-t px-5 py-3 empty:hidden [.border-t]:pt-3'>
        <PartnerMainAction partner={partner} sendAction={sendAction} />
      </CardFooter>
    </Card>
  )
}
