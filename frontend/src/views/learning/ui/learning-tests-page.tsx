import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'

export function LearningTestsPage() {
  return (
    <main className='mx-auto max-w-4xl space-y-5 px-4 py-10 sm:px-6'>
      <p className='text-muted-foreground text-sm'>Learning</p>
      <h1 className='text-3xl font-semibold'>Tests</h1>
      <p className='text-muted-foreground max-w-2xl'>
        Create a standalone test, or open a test shared with you using its link.
      </p>
      <div className='flex flex-wrap gap-3'>
        <Button asChild>
          <Link href='/learning/tests/new'>Create a test</Link>
        </Button>
        <Button asChild variant='outline'>
          <Link href='/learning/topics/new'>Create a topic</Link>
        </Button>
        <Button asChild variant='outline'>
          <Link href='/learning/topics/mine'>My topics</Link>
        </Button>
      </div>
    </main>
  )
}
