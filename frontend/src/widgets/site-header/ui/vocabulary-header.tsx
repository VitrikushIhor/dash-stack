import { ROUTES } from '@/shared/config'
import { type User } from '@/entities/user'
import { SiteHeader } from './site-header'

type VocabularyHeaderProps = {
  user: User | null
}

const VOCABULARY_BRAND = { label: 'Vocabulary', href: ROUTES.vocabCatalog }

export function VocabularyHeader({ user }: VocabularyHeaderProps) {
  return (
    <SiteHeader
      brand={VOCABULARY_BRAND}
      mobileMenuTitle='Vocabulary'
      navLabel='Vocabulary navigation'
      user={user}
    />
  )
}
