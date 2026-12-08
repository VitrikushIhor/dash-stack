'use client'

import Link from 'next/link'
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
  const reorderDisabled =
    editor.isSaving ||
    editor.isPublishing ||
    editor.isCopying ||
    editor.isRemovingExercise ||
    editor.isReloadingLatest ||
    editor.accessDenied ||
    editor.conflicted ||
    editor.hasPendingPublication ||
    editor.pendingCopy !== null ||
    editor.pendingRemoval !== null ||
    editor.pendingRestoration !== null

  if (editor.accessDenied) {
    return (
      <main className='mx-auto max-w-4xl space-y-4 p-6'>
        <h1 className='text-2xl font-semibold'>Draft access unavailable</h1>
        <p role='alert'>{editor.error}</p>
        <Button
          variant='outline'
          disabled={editor.isReloadingLatest}
          onClick={() => void editor.checkAccessAndReload()}
        >
          {editor.isReloadingLatest
            ? 'Checking access…'
            : 'Check access and reload'}
        </Button>
      </main>
    )
  }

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
          editor.hasPendingPublication ||
          editor.pendingRestoration !== null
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
              editor.hasPendingPublication ||
              editor.pendingRestoration !== null ||
              editor.pendingRemoval !== null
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
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='text-muted-foreground text-xs'>
                    {exercise.draftPosition === null &&
                    exercise.publishedPosition !== null
                      ? exercise.status === 'RESTRICTED'
                        ? 'Pending removal · Restricted'
                        : 'Pending removal'
                      : exercise.status === 'AVAILABLE'
                        ? 'Available'
                        : exercise.status === 'RESTRICTED'
                          ? 'Restricted'
                          : 'Deleted'}
                  </span>
                  {exercise.draftPosition === null &&
                    exercise.publishedPosition !== null &&
                    exercise.status === 'AVAILABLE' && (
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        disabled={
                          editor.isSaving ||
                          editor.isPublishing ||
                          editor.isCopying ||
                          editor.isRemovingExercise ||
                          editor.isRestoringExercise ||
                          editor.isReloadingLatest ||
                          editor.conflicted ||
                          editor.hasPendingPublication ||
                          editor.pendingCopy !== null ||
                          editor.pendingRemoval !== null ||
                          (editor.pendingRestoration !== null &&
                            editor.pendingRestoration.testId !==
                              exercise.testId) ||
                          (editor.pendingRestoration === null && editor.dirty)
                        }
                        onClick={() => editor.restoreExercise(exercise.testId)}
                      >
                        {editor.pendingRestoration?.testId === exercise.testId
                          ? 'Retry restore'
                          : 'Restore to draft'}
                      </Button>
                    )}
                  {exercise.draftPosition !== null && (
                    <>
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        aria-label={`Move ${exercise.title ?? 'exercise'} up`}
                        disabled={
                          reorderDisabled ||
                          editor.exerciseOrder.indexOf(exercise.testId) === 0
                        }
                        onClick={() => editor.moveExercise(exercise.testId, -1)}
                      >
                        Move up
                      </Button>
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        aria-label={`Move ${exercise.title ?? 'exercise'} down`}
                        disabled={
                          reorderDisabled ||
                          editor.exerciseOrder.indexOf(exercise.testId) ===
                            editor.exerciseOrder.length - 1
                        }
                        onClick={() => editor.moveExercise(exercise.testId, 1)}
                      >
                        Move down
                      </Button>
                    </>
                  )}
                  {exercise.status !== 'DELETED' && (
                    <>
                      {exercise.status === 'AVAILABLE' && (
                        <Button asChild variant='outline' size='sm'>
                          <Link
                            href={`/learning/tests/${encodeURIComponent(exercise.testId)}/edit`}
                            prefetch={false}
                          >
                            Edit exercise
                          </Link>
                        </Button>
                      )}
                      {exercise.draftPosition !== null &&
                        (exercise.publishedPosition !== null ? (
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            disabled={
                              editor.isRemovingExercise ||
                              editor.pendingRestoration !== null ||
                              editor.pendingRemoval !== null
                            }
                            onClick={() =>
                              editor.removeExercise(exercise.testId)
                            }
                          >
                            Remove from draft
                          </Button>
                        ) : exercise.status === 'RESTRICTED' ? (
                          <Button
                            type='button'
                            variant='destructive'
                            size='sm'
                            disabled={
                              editor.isRemovingExercise ||
                              editor.pendingRestoration !== null ||
                              editor.pendingRemoval !== null
                            }
                            onClick={() =>
                              editor.removeExercise(exercise.testId, 'DELETE')
                            }
                          >
                            Delete restricted test
                          </Button>
                        ) : (
                          <>
                            <Button
                              type='button'
                              variant='outline'
                              size='sm'
                              disabled={
                                editor.isRemovingExercise ||
                                editor.pendingRestoration !== null ||
                                editor.pendingRemoval !== null
                              }
                              onClick={() =>
                                editor.removeExercise(
                                  exercise.testId,
                                  'KEEP_PRIVATE'
                                )
                              }
                            >
                              Keep private
                            </Button>
                            <Button
                              type='button'
                              variant='destructive'
                              size='sm'
                              disabled={
                                editor.isRemovingExercise ||
                                editor.pendingRestoration !== null ||
                                editor.pendingRemoval !== null
                              }
                              onClick={() =>
                                editor.removeExercise(exercise.testId, 'DELETE')
                              }
                            >
                              Delete copy
                            </Button>
                          </>
                        ))}
                    </>
                  )}
                  {editor.pendingRemoval?.testId === exercise.testId &&
                    !editor.isRemovingExercise && (
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        onClick={() => editor.removeExercise()}
                      >
                        Retry removal
                      </Button>
                    )}
                </div>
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
