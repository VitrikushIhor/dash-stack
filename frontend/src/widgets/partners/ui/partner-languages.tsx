import type { PublicProfile } from '@/shared/api/social-api'
import { LevelPill } from '@/shared/ui/level-pill'
import {
  type LanguageOption,
  getLanguageName,
} from '@/entities/language-profile'

/** On their tint, `text-primary` of these levels has a contrast below 4.5. */
const READABLE_TEXT: Partial<Record<PublicProfile['learningLevel'], string>> = {
  B1: 'text-foreground',
  B2: 'text-foreground',
}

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
        <LevelPill
          level={learningLevel}
          className={READABLE_TEXT[learningLevel]}
        />
      </dd>
    </>
  )
}
