'use client'

import Link from 'next/link'
import { Loader2, ShieldAlert, TriangleAlert } from 'lucide-react'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui/core/button'
import {
  LEARNING_PILL_TONE,
  LEARNING_STATE_CARD_HEADING,
  LearningConfirmationDialog,
  LearningSectionCard,
  LearningStateCard,
  LearningVisibilityControl,
  VISIBILITY_CONTROL_LAYOUT,
  useLearningConfirmation,
} from '@/entities/learning'
import type { LearningDraftView } from '../model/use-learning-draft-state'
import { useLearningEditor } from '../model/use-learning-editor'
import { LearningGroupsEditor } from './learning-groups-editor'
import { LearningMetadataFields } from './learning-metadata-fields'

function saveStatusLabel({
  isReloadingLatest,
  isSaving,
  dirty,
}: {
  isReloadingLatest: boolean
  isSaving: boolean
  dirty: boolean
}): string {
  if (isReloadingLatest) return 'Loading latest draft…'
  if (isSaving) return 'Saving…'
  return dirty ? 'Unsaved changes' : 'Saved'
}

export function LearningEditorForm({
  testId,
  initialDraft,
  loadLatest,
}: {
  testId: string
  initialDraft: LearningDraftView
  loadLatest: () => Promise<LearningDraftView | undefined>
}) {
  const confirmation = useLearningConfirmation()
  const editor = useLearningEditor({
    testId,
    initialDraft,
    loadLatest,
    requestConfirmation: confirmation.request,
  })
  const {
    groups,
    topicId,
    setGroups,
    dirty,
    error,
    conflicted,
    accessDenied,
    publishIssues,
    visibility,
    setVisibility,
    hasPendingVisibility,
    hasPendingPublication,
    isSaving,
    isPublishing,
    isChangingVisibility,
    isReloadingLatest,
    canSave,
    canPublish,
    canChangeVisibility,
    changeVisibility,
    save,
    publish,
    reloadLatest,
  } = editor
  if (accessDenied) {
    return (
      <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
        <LearningConfirmationDialog confirmation={confirmation} />
        <LearningStateCard
          icon={ShieldAlert}
          tone={LEARNING_PILL_TONE.WARNING}
          heading={LEARNING_STATE_CARD_HEADING.H1}
          title='Draft access unavailable'
          description={error ?? undefined}
          descriptionIsAlert
          actions={
            <Button variant='outline' onClick={() => void reloadLatest()}>
              Check access and reload
            </Button>
          }
        />
      </main>
    )
  }
  const issuesCallout = publishIssues.length > 0 && (
    <div className='bg-warning/20 rounded-lg p-3 text-sm text-amber-800 dark:text-amber-300'>
      <h2 className='flex items-center gap-2 font-semibold'>
        <TriangleAlert className='size-4 shrink-0' aria-hidden='true' />
        Complete these items before publishing
      </h2>
      <ul className='mt-2 list-disc space-y-1 pl-6'>
        {publishIssues.map((issue) => (
          <li key={issue}>{issue}</li>
        ))}
      </ul>
    </div>
  )
  return (
    <main className='mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8'>
      <LearningConfirmationDialog confirmation={confirmation} />
      <header className='flex flex-wrap items-center justify-between gap-4'>
        <div>
          <p className='text-muted-foreground text-sm'>Learning test · draft</p>
          <h1 className='text-3xl font-semibold'>Edit test</h1>
        </div>
        <div className='flex flex-wrap items-center gap-3'>
          <Button asChild variant='outline'>
            <Link
              prefetch={false}
              href={
                topicId
                  ? ROUTES.learningTopicEdit(topicId)
                  : ROUTES.learningTest(testId)
              }
            >
              {topicId ? 'Back to topic' : 'View test'}
            </Link>
          </Button>
          <output className='text-muted-foreground text-sm'>
            {saveStatusLabel({ isReloadingLatest, isSaving, dirty })}
          </output>
          <Button
            type='button'
            onClick={save}
            disabled={!canSave}
            aria-busy={isSaving}
          >
            {isSaving && (
              <Loader2 className='size-4 animate-spin' aria-hidden='true' />
            )}
            Save draft
          </Button>
        </div>
      </header>
      {topicId !== null && (
        <p className='text-muted-foreground bg-card rounded-md border p-3 text-sm'>
          This exercise belongs to a topic. Save changes here; publish the
          exercise and manage its visibility from the topic editor.
        </p>
      )}
      {error && (
        <p
          role='alert'
          className='border-destructive/40 bg-destructive/5 text-destructive rounded-lg border p-3 text-sm'
        >
          {error}
        </p>
      )}
      {conflicted && (
        <section className='border-destructive/40 bg-destructive/5 rounded-lg border p-4'>
          <h2 className='text-destructive font-semibold'>
            This draft changed elsewhere
          </h2>
          <p className='text-muted-foreground mt-1 text-sm'>
            Your local edits are still here. Load the latest draft only if you
            want to discard them.
          </p>
          <Button
            className='mt-3'
            type='button'
            variant='outline'
            disabled={isReloadingLatest}
            onClick={() => void reloadLatest()}
          >
            Load latest draft
          </Button>
        </section>
      )}
      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start'>
        <fieldset disabled={isReloadingLatest} className='min-w-0 space-y-6'>
          <LearningMetadataFields
            title={editor.title}
            description={editor.description}
            onTitleChange={editor.setTitle}
            onDescriptionChange={editor.setDescription}
          />
          <LearningGroupsEditor
            groups={groups}
            onChange={setGroups}
            requestConfirmation={confirmation.request}
          />
        </fieldset>
        {topicId === null ? (
          <LearningSectionCard
            className='lg:sticky lg:top-6'
            header={
              <h2 className='text-lg font-semibold'>Publish and access</h2>
            }
            contentClassName='space-y-4 p-4'
          >
            {issuesCallout}
            <p className='text-muted-foreground text-sm'>
              Publishing uses the last saved version. Visibility changes apply
              immediately to published content.
            </p>
            <Button
              className='w-full'
              type='button'
              disabled={!canPublish}
              onClick={publish}
              aria-busy={isPublishing}
            >
              {isPublishing && (
                <Loader2 className='size-4 animate-spin' aria-hidden='true' />
              )}
              {isPublishing
                ? 'Publishing…'
                : hasPendingPublication
                  ? 'Retry publish'
                  : 'Publish saved version'}
            </Button>
            <div className='border-t pt-4'>
              <LearningVisibilityControl
                layout={VISIBILITY_CONTROL_LAYOUT.STACKED}
                visibility={visibility}
                onVisibilityChange={setVisibility}
                selectDisabled={hasPendingVisibility || isReloadingLatest}
                canChangeVisibility={canChangeVisibility}
                isChangingVisibility={isChangingVisibility}
                hasPendingVisibility={hasPendingVisibility}
                onChangeVisibility={() => void changeVisibility()}
              />
            </div>
          </LearningSectionCard>
        ) : (
          issuesCallout
        )}
      </div>
    </main>
  )
}
