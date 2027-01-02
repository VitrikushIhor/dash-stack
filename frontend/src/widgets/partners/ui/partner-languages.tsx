import type { PublicProfile } from '@/shared/api/social-api'
import {
  type LanguageOption,
  getLanguageName,
} from '@/entities/language-profile'
import { PartnerLevelPill } from '@/entities/partner'

type PartnerLanguagesProps = {
  profile: PublicProfile
  languages: readonly LanguageOption[]
}

/** Rows of a description list with two columns. */
export function PartnerLanguages({
  profile: { nativeLanguages, learningLanguage, learningLevel },
  languages,
}: PartnerLanguagesProps) {
  return (
    <>
      <dt className='text-muted-foreground'>Speaks</dt>
      <dd className='font-medium'>
        {nativeLanguages
          .map((code) => getLanguageName(languages, code))
          .join(', ')}
      </dd>
      <dt className='text-muted-foreground'>Learns</dt>
      <dd className='flex flex-wrap items-center gap-x-2 font-medium'>
        {getLanguageName(languages, learningLanguage)}{' '}
        <PartnerLevelPill level={learningLevel} />
      </dd>
    </>
  )
}
