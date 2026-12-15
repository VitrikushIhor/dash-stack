import Link from 'next/link'
import { Lock } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import {
  LEARNING_STATE_CARD_HEADING,
  LearningStateCard,
} from './learning-state-card'

export function LearningSignInState({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
      <LearningStateCard
        icon={Lock}
        title={title}
        description={description}
        heading={LEARNING_STATE_CARD_HEADING.H1}
        actions={
          <Button asChild>
            <Link href='/sign-in'>Sign in</Link>
          </Button>
        }
      />
    </main>
  )
}
