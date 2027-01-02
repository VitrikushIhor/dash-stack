import { LanguageProfileFormSkeleton } from '@/features/chat/edit-language-profile'
import { LanguageProfileLayout } from './language-profile-layout'

export function LanguageProfilePageSkeleton() {
  return (
    <LanguageProfileLayout>
      <LanguageProfileFormSkeleton />
    </LanguageProfileLayout>
  )
}
