import { LanguageProfileFormSkeleton } from '@/features/edit-language-profile'
import { LanguageProfileLayout } from './language-profile-layout'

export function LanguageProfilePageSkeleton() {
  return (
    <LanguageProfileLayout>
      <LanguageProfileFormSkeleton />
    </LanguageProfileLayout>
  )
}
