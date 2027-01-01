import type { PublicProfile } from '@/shared/api/social-api'
import { LevelPill } from '@/shared/ui/level-pill'
import {
  type LanguageOption,
  getLanguageName,
} from '@/entities/language-profile'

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
        <LevelPill level={learningLevel} />
      </dd>
    </>
  )
}
