import Link from 'next/link'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { StudyEmptyState } from '@/features/study-vocab/session-ui'

export function StudySignInState({
  deckId,
  mode,
  filters,
}: {
  readonly deckId: string
  readonly mode: string
  readonly filters: { onlyDue: boolean; onlyStarred: boolean }
}) {
  const studyHref = `${ROUTES.vocabDeck(deckId)}/${mode}`
  const query = new URLSearchParams()
  if (filters.onlyDue) query.set('onlyDue', 'true')
  if (filters.onlyStarred) query.set('onlyStarred', 'true')
  const signInQuery = new URLSearchParams({
    redirect: `${studyHref}?${query.toString()}`,
  })

  return (
    <StudyEmptyState
      title='Sign in to use study filters'
      description='Due and starred filters are based on your own progress. Sign in to use them, or study every card in this deck.'
      actions={
        <>
          <Button asChild>
            <Link href={`${ROUTES.signIn}?${signInQuery.toString()}`}>
              Sign in
            </Link>
          </Button>
          <Button variant='outline' asChild>
            <Link href={studyHref}>Study all cards</Link>
          </Button>
        </>
      }
    />
  )
}
