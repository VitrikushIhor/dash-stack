import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'

export function LearningSignInState({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <main className='mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6'>
      <h1 className='text-3xl font-semibold'>{title}</h1>
      <p className='text-muted-foreground'>{description}</p>
      <Button asChild>
        <Link href='/sign-in'>Sign in</Link>
      </Button>
    </main>
  )
}
