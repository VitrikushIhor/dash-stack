import Link from 'next/link'
import { UserIcon } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { EmptyState } from '@/shared/ui/feedback'
import { getMyLanguageProfile } from '@/entities/language-profile/server'
import { LoadFailedState } from './load-failed-state'
import { PartnersLayout } from './partners-layout'

/** The search is a placeholder: CH-F3 adds it for people who have a language profile. */
export async function PartnersPage() {
  const result = await getMyLanguageProfile()

  if (!result.ok) {
    return (
      <PartnersLayout>
        <LoadFailedState error={result.error} title='Couldn’t load partners' />
      </PartnersLayout>
    )
  }

  if (!result.data) {
    return (
      <PartnersLayout>
        <EmptyState
          icon={UserIcon}
          title='Tell us which languages you speak'
          description='We need your languages and level to find people for you.'
          className='bg-card border-solid'
          action={
            <Button asChild>
              <Link href={ROUTES.partnersProfile}>Fill in my profile</Link>
            </Button>
          }
        />
      </PartnersLayout>
    )
  }

  return <PartnersLayout />
}
