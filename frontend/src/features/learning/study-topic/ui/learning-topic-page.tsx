'use client'

import Link from 'next/link'
import { ChevronLeft, Pencil } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/core/tabs'
import {
  LEARNING_PILL_TONE,
  LearningErrorState,
  LearningLevelPill,
  LearningStatusPill,
  LearningTopicMaterials,
  type LearningTopicPlayerExercise,
  toLearningEnglishLevel,
  useLearningPageLifetime,
} from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningTopicOpening } from '../model/use-learning-topic-opening'
import { LearningTopicPlayerSkeleton } from './learning-topic-player-skeleton'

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
    <article className='bg-card flex flex-col gap-4 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between'>
      <div className='space-y-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <h2 className='font-semibold'>{title}</h2>
          {!available && (
            <LearningStatusPill tone={LEARNING_PILL_TONE.WARNING}>
              Restricted
            </LearningStatusPill>
          )}
        </div>
        {exercise.description && (
          <p className='text-muted-foreground text-sm'>
            {exercise.description}
          </p>
        )}
      </div>
      {available ? (
        <Button asChild>
          <Link href={ROUTES.learningTopicExercise(topicId, exercise.testId)}>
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
      <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
        <LearningErrorState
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
      <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
        <LearningErrorState
          title='Topic unavailable'
          message={opening.error ?? 'This topic could not be opened.'}
          reset={opening.retry}
        />
      </main>
    )

  const { content, viewerCanEdit } = opening.opened
  return (
    <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
      <Link
        href={ROUTES.learningTopics}
        className='text-primary focus-visible:ring-ring inline-flex items-center gap-1 rounded-sm text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none'
      >
        <ChevronLeft className='size-4' aria-hidden='true' />
        All topics
      </Link>
      <header className='flex flex-wrap items-start justify-between gap-4'>
        <div className='space-y-2'>
          {content.englishLevel && (
            <div>
              <span className='sr-only'>English level: </span>
              <LearningLevelPill
                level={toLearningEnglishLevel(content.englishLevel)}
              />
            </div>
          )}
          <p className='text-muted-foreground text-sm'>Learning topic</p>
          <h1 className='text-3xl font-semibold'>{content.title}</h1>
          {content.description && (
            <p className='text-muted-foreground max-w-2xl'>
              {content.description}
            </p>
          )}
        </div>
        {viewerCanEdit && (
          <Button variant='outline' asChild>
            <Link href={ROUTES.learningTopicEdit(topicId)}>
              <Pencil className='size-4' aria-hidden='true' />
              Edit topic
            </Link>
          </Button>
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
            ticket={opening.openingTicket}
          />
        </TabsContent>
      </Tabs>
    </main>
  )
}
