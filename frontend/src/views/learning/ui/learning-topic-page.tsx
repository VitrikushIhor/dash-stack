'use client'

import Link from 'next/link'
import { Button } from '@/shared/ui/core/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/core/tabs'
import { ErrorFallback } from '@/shared/ui/error-state'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import type { LearningTopicPlayerExercise } from '../model/learning-topic-player.schema'
import { useLearningPageLifetime } from '../model/use-learning-page-lifetime'
import { useLearningTopicOpening } from '../model/use-learning-topic-opening'
import { LearningTopicMaterials } from './learning-topic-materials'
import { LearningTopicPlayerSkeleton } from './skeletons/learning-topic-player-skeleton'

function ExerciseCard({
  exercise,
  topicId,
}: {
  exercise: LearningTopicPlayerExercise
  topicId: string
}) {
  const title = exercise.title?.trim() || `Exercise ${exercise.position + 1}`
  const available = exercise.status === 'AVAILABLE'
  return (
    <article className='flex flex-col gap-4 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between'>
      <div className='space-y-1'>
        <h2 className='font-semibold'>{title}</h2>
        {exercise.description && (
          <p className='text-muted-foreground text-sm'>
            {exercise.description}
          </p>
        )}
      </div>
      {available ? (
        <Button asChild>
          <Link
            href={`/learning/topics/${encodeURIComponent(topicId)}/exercises/${encodeURIComponent(exercise.testId)}`}
          >
            Start exercise
          </Link>
        </Button>
      ) : (
        <Button disabled variant='outline' aria-disabled='true'>
          Temporarily unavailable
        </Button>
      )}
    </article>
  )
}

export function LearningTopicPage({ topicId }: { topicId: string }) {
  const session = useCurrentUserState()
  if (session.authState.status === AUTH_STATE_STATUS.LOADING)
    return <LearningTopicPlayerSkeleton />
  if (session.authState.status === AUTH_STATE_STATUS.ERROR)
    return (
      <main className='mx-auto max-w-4xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Session unavailable'
          message={session.authState.message}
          reset={() => void session.refetch()}
        />
      </main>
    )

  const principal =
    session.authState.status === AUTH_STATE_STATUS.AUTHENTICATED
      ? session.authState.user.id
      : 'guest'
  return (
    <LearningTopicSession key={`${topicId}:${principal}`} topicId={topicId} />
  )
}

function LearningTopicSession({ topicId }: { topicId: string }) {
  const lifetime = useLearningPageLifetime()
  const opening = useLearningTopicOpening(topicId, true, lifetime.isActive)

  if (opening.isLoading) return <LearningTopicPlayerSkeleton />
  if (opening.error || !opening.opened)
    return (
      <main className='mx-auto max-w-4xl px-4 py-8 sm:px-6'>
        <ErrorFallback
          title='Topic unavailable'
          message={opening.error ?? 'This topic could not be opened.'}
          reset={opening.retry}
        />
      </main>
    )

  const { content } = opening.opened
  return (
    <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
      <header className='space-y-2'>
        <p className='text-muted-foreground text-sm'>Learning topic</p>
        <h1 className='text-3xl font-semibold'>{content.title}</h1>
        {content.description && (
          <p className='text-muted-foreground max-w-2xl'>
            {content.description}
          </p>
        )}
        {content.englishLevel && (
          <p className='text-muted-foreground text-sm'>
            English level: {content.englishLevel}
          </p>
        )}
      </header>

      <Tabs defaultValue='exercises'>
        <TabsList aria-label='Topic sections'>
          <TabsTrigger value='exercises'>Exercises</TabsTrigger>
          <TabsTrigger value='materials'>Materials</TabsTrigger>
        </TabsList>
        <TabsContent value='exercises' className='space-y-4 pt-5'>
          {content.exercises.length === 0 ? (
            <p className='text-muted-foreground py-8 text-center'>
              There are no exercises for this topic yet.
            </p>
          ) : (
            content.exercises.map((exercise) => (
              <ExerciseCard
                key={exercise.testId}
                exercise={exercise}
                topicId={topicId}
              />
            ))
          )}
        </TabsContent>
        <TabsContent value='materials' className='pt-5'>
          <LearningTopicMaterials
            content={content.materials.content}
            topicId={topicId}
            ticket={opening.openingTicket ?? ''}
          />
        </TabsContent>
      </Tabs>
    </main>
  )
}
