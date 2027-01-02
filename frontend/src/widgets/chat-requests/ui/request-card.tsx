import { type ReactNode } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Card } from '@/shared/ui/core/card'
import { LocalDateTime } from '@/shared/ui/local-date-time'
import { type ChatRequest } from '@/entities/chat-request'
import {
  type LanguageOption,
  getLanguageName,
} from '@/entities/language-profile'
import { PartnerAvatar, PartnerLevelPill } from '@/entities/partner'

type RequestCardProps = {
  request: ChatRequest
  languages: readonly LanguageOption[]
  actions: ReactNode
}

export function RequestCard({
  request: { partner, intro, sentAt },
  languages,
  actions,
}: RequestCardProps) {
  const { userId, displayName, nativeLanguages, learningLanguage } = partner
  const speaks = nativeLanguages
    .map((code) => getLanguageName(languages, code))
    .join(', ')

  return (
    <Card className='flex-row items-start gap-4 p-5 shadow-xs'>
      <PartnerAvatar profile={partner} />
      <div className='flex min-w-0 flex-1 flex-col gap-2.5'>
        <div className='flex flex-wrap items-baseline gap-x-3 gap-y-0.5'>
          <h2 className='text-lg leading-6 font-semibold wrap-anywhere'>
            <Link
              href={ROUTES.partner(userId)}
              className='focus-visible:outline-ring rounded-sm hover:underline focus-visible:outline-2'
            >
              {displayName}
            </Link>
          </h2>
          <p className='text-muted-foreground text-sm'>
            Speaks {speaks}, learns{' '}
            {getLanguageName(languages, learningLanguage)}{' '}
            <PartnerLevelPill level={partner.learningLevel} />
          </p>
          <p className='text-muted-foreground text-sm sm:ms-auto'>
            <LocalDateTime value={sentAt} />
          </p>
        </div>
        <p className='text-sm wrap-anywhere whitespace-pre-line'>{intro}</p>
        {actions}
      </div>
    </Card>
  )
}
