import Link from 'next/link'
import { ROUTES } from '@/shared/config'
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
          <Link href={ROUTES.learningTestNew}>Create a test</Link>
        </Button>
        <Button asChild variant='outline'>
          <Link href={ROUTES.learningTopicNew}>Create a topic</Link>
        </Button>
        <Button asChild variant='outline'>
          <Link href={ROUTES.learningTopics}>Browse topics</Link>
        </Button>
      </div>
    </main>
  )
}
