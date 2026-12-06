'use client'

import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import { useLearningConfirmation } from '../model/use-learning-confirmation'
import { useLearningTopicEditor } from '../model/use-learning-topic-editor'
import { LearningConfirmationDialog } from './learning-confirmation-dialog'
import { LearningTestCopySourcePicker } from './learning-test-copy-source-picker'
import { LearningTopicMaterialsEditor } from './learning-topic-materials-editor'
import { LearningTopicMetadataFields } from './learning-topic-metadata-fields'

type TopicDraftView = Awaited<ReturnType<typeof topicAuthoringApi.getDraft>>

export function LearningTopicEditorForm({
  topicId,
  actorId,
  initialDraft,
  loadLatest,
}: {
  topicId: string
  actorId: string
  initialDraft: TopicDraftView
  loadLatest: () => Promise<TopicDraftView | undefined>
}) {
  const confirmation = useLearningConfirmation()
  const editor = useLearningTopicEditor({
    topicId,
    initialDraft,
    loadLatest,
    requestConfirmation: confirmation.request,
  })

  return (
    <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
      <LearningConfirmationDialog confirmation={confirmation} />
      <header className='flex flex-wrap items-center justify-between gap-4'>
        <div>
          <p className='text-muted-foreground text-sm'>
            Learning topic · draft
          </p>
          <h1 className='text-3xl font-semibold'>Edit topic</h1>
        </div>
        <div className='flex items-center gap-3'>
          <span role='status' className='text-muted-foreground text-sm'>
            {editor.isReloadingLatest
              ? 'Loading latest draft…'
              : editor.isSaving
                ? 'Saving…'
                : editor.dirty
                  ? 'Unsaved changes'
                  : 'Saved'}
          </span>
          <Button
            type='button'
            onClick={editor.save}
            disabled={!editor.canSave}
            aria-busy={editor.isSaving}
          >
            {editor.isSaving && (
              <Loader2 className='size-4 animate-spin' aria-hidden='true' />
            )}
            Save draft
          </Button>
        </div>
      </header>

      {editor.error && (
        <p
          role='alert'
          className='border-destructive/40 text-destructive rounded-md border p-3 text-sm'
        >
          {editor.error}
        </p>
      )}
      {editor.conflicted && (
        <section className='border-destructive/40 rounded-lg border p-4'>
          <h2 className='font-semibold'>This draft changed elsewhere</h2>
          <p className='mt-1 text-sm'>
            Your local edits are still here. Load the latest draft only if you
            want to discard them.
          </p>
          <Button
            className='mt-3'
            type='button'
            variant='outline'
            disabled={editor.isReloadingLatest}
            onClick={() => void editor.reloadLatest()}
          >
            Load latest draft
          </Button>
        </section>
      )}

      <fieldset
        disabled={
          editor.isSaving ||
          editor.isPublishing ||
          editor.isReloadingLatest ||
          editor.hasPendingPublication
        }
        className='space-y-6 disabled:opacity-80'
      >
        <LearningTopicMetadataFields
          title={editor.content.title}
          description={editor.content.description}
          englishLevel={editor.content.englishLevel}
          onTitleChange={editor.setTitle}
          onDescriptionChange={editor.setDescription}
          onEnglishLevelChange={editor.setEnglishLevel}
        />
        <LearningTopicMaterialsEditor
          key={`${topicId}:${editor.revision}`}
          materials={editor.content.materials}
          onChange={editor.setMaterials}
        />
      </fieldset>

      <section className='space-y-4 rounded-xl border p-5'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div>
            <h2 className='text-xl font-semibold'>Exercises</h2>
            <p className='text-muted-foreground mt-1 text-sm'>
              Topic exercises are independent copies. Removing one from this
              topic does not change its original or other copies.
            </p>
          </div>
          <LearningTestCopySourcePicker
            actorId={actorId}
            disabled={
              editor.isSaving ||
              editor.isPublishing ||
              editor.isReloadingLatest ||
              editor.conflicted ||
              editor.hasPendingPublication
            }
            pendingCopy={editor.pendingCopy?.source ?? null}
            exerciseCount={editor.exercises.length}
            isCopying={editor.isCopying}
            onCopy={editor.copyExercise}
          />
        </div>
        {editor.exercises.length === 0 ? (
          <p className='text-muted-foreground rounded-md border border-dashed p-4 text-sm'>
            No exercises have been added to this topic yet.
          </p>
        ) : (
          <ol className='space-y-2'>
            {editor.exercises.map((exercise) => (
              <li
                key={exercise.testId}
                className='flex items-center justify-between gap-4 rounded-md border p-3'
              >
                <div>
                  <p className='font-medium'>
                    {exercise.title ?? 'Exercise unavailable'}
                  </p>
                  <p className='text-muted-foreground text-sm'>
                    {exercise.draftPosition === null
                      ? 'Not in draft'
                      : `Draft position ${exercise.draftPosition + 1}`}
                    {exercise.publishedPosition !== null &&
                      ` · Published position ${exercise.publishedPosition + 1}`}
                  </p>
                </div>
                <span className='text-muted-foreground text-xs'>
                  {exercise.status === 'AVAILABLE'
                    ? 'Available'
                    : exercise.status === 'RESTRICTED'
                      ? 'Restricted'
                      : 'Deleted'}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className='flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5'>
        <div>
          <h2 className='text-lg font-semibold'>Publish topic</h2>
          <p className='text-muted-foreground mt-1 text-sm'>
            Publishing applies the saved materials and exercise order. Learners
            cannot see this draft.
          </p>
        </div>
        <Button
          type='button'
          disabled={!editor.canPublish}
          onClick={editor.publish}
          aria-busy={editor.isPublishing}
        >
          {editor.isPublishing && (
            <Loader2 className='size-4 animate-spin' aria-hidden='true' />
          )}
          {editor.hasPendingPublication
            ? 'Retry publish'
            : editor.isPublishing
              ? 'Publishing…'
              : 'Publish saved version'}
        </Button>
      </section>
    </main>
  )
}
