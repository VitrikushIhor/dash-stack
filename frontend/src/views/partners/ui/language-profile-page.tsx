import {
  getLanguageOptions,
  getMyLanguageProfile,
} from '@/entities/language-profile/server'
import { requireAuthenticatedUser } from '@/entities/user/server'
import { LanguageProfileForm } from '@/features/chat/edit-language-profile'
import { LanguageProfileLayout } from './language-profile-layout'
import { LoadFailedState } from './load-failed-state'

export async function LanguageProfilePage() {
  const [{ firstName, lastName, avatar }, result] = await Promise.all([
    requireAuthenticatedUser(),
    getMyLanguageProfile(),
  ])

  return (
    <LanguageProfileLayout>
      {result.ok ? (
        <LanguageProfileForm
          account={{ firstName, lastName, avatar }}
          profile={result.data}
          languages={getLanguageOptions()}
        />
      ) : (
        // An empty form here would replace the saved profile.
        <LoadFailedState
          error={result.error}
          title='Couldn’t load your profile'
        />
      )}
    </LanguageProfileLayout>
  )
}
