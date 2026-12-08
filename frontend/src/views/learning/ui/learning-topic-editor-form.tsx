'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/core/alert-dialog'
import { Button } from '@/shared/ui/core/button'
import { Label } from '@/shared/ui/core/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/core/radio-group'
import type { LearningTopicDeletionChoice } from '../api/generated/graphql'
import { learningQueryKeys } from '../api/learning-query-keys'
import { useDeleteLearningTopicMutation } from '../api/mutations/use-delete-learning-topic-mutation'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import {
  isDefinitiveLearningFailure,
  learningErrorMessage,
} from '../model/learning-errors'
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
  const router = useRouter()
  const queryClient = useQueryClient()
  const deleteTopicMutation = useDeleteLearningTopicMutation()
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteChoice, setDeleteChoice] =
    useState<LearningTopicDeletionChoice>('KEEP_PRIVATE')
  const [pendingDeleteOperation, setPendingDeleteOperation] = useState<{
    choice: LearningTopicDeletionChoice
    operationId: string
  } | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const deleteOperation = useRef<{
    choice: LearningTopicDeletionChoice
    operationId: string
    expectedRevision: number
  } | null>(null)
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

  const confirmTopicDeletion = async () => {
    const operation = deleteOperation.current ?? {
      choice: deleteChoice,
      operationId: crypto.randomUUID(),
      expectedRevision: editor.revision,
    }
    deleteOperation.current = operation
    setPendingDeleteOperation(operation)
    setDeleteError(null)
    try {
      await deleteTopicMutation.mutateAsync({
        topicId,
        expectedRevision: operation.expectedRevision,
        choice: operation.choice,
        operationId: operation.operationId,
      })
      deleteOperation.current = null
      setPendingDeleteOperation(null)
      queryClient.removeQueries({
        queryKey: learningQueryKeys.topicDraft(actorId, topicId),
      })
      router.push('/learning/tests')
    } catch (error: unknown) {
      if (isDefinitiveLearningFailure(error)) {
        deleteOperation.current = null
        setPendingDeleteOperation(null)
      }
      setDeleteError(learningErrorMessage(error))
    }
  }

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
      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!deleteTopicMutation.isPending) setDeleteDialogOpen(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this topic?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className='block'>
                This removes the topic from your library. Original tests and
                copies in other topics are independent and will not be changed.
              </span>
              {editor.dirty && (
                <span className='mt-2 block'>
                  Unsaved changes to this topic will be discarded.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <RadioGroup
            aria-label='What should happen to this topic’s exercises?'
            value={pendingDeleteOperation?.choice ?? deleteChoice}
            onValueChange={(value) => {
              if (pendingDeleteOperation === null) {
                if (value === 'KEEP_PRIVATE' || value === 'DELETE') {
                  setDeleteChoice(value)
                }
              }
            }}
            disabled={
              pendingDeleteOperation !== null || deleteTopicMutation.isPending
            }
          >
            <div className='flex items-start gap-3 rounded-md border p-3'>
              <RadioGroupItem
                id='learning-topic-delete-keep-private'
                value='KEEP_PRIVATE'
              />
              <Label htmlFor='learning-topic-delete-keep-private'>
                Keep exercises private in my library
              </Label>
            </div>
            <div className='flex items-start gap-3 rounded-md border p-3'>
              <RadioGroupItem
                id='learning-topic-delete-delete-exercises'
                value='DELETE'
              />
              <Label htmlFor='learning-topic-delete-delete-exercises'>
                Delete the topic exercises too
              </Label>
            </div>
          </RadioGroup>
          {deleteError && <p role='alert'>{deleteError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTopicMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              type='button'
              variant='destructive'
              onClick={() => void confirmTopicDeletion()}
              disabled={deleteTopicMutation.isPending}
              aria-busy={deleteTopicMutation.isPending}
            >
              {deleteTopicMutation.isPending ? 'Deleting…' : 'Delete topic'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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

      <section className='border-destructive/40 space-y-3 rounded-xl border p-5'>
        <div>
          <h2 className='font-semibold'>Delete topic</h2>
          <p className='text-muted-foreground mt-1 text-sm'>
            Choose whether its exercises should remain private or be deleted.
            Independent copies in other topics are unaffected.
          </p>
        </div>
        <Button
          type='button'
          variant='destructive'
          onClick={() => setDeleteDialogOpen(true)}
          disabled={
            editor.isSaving ||
            editor.isPublishing ||
            editor.isCopying ||
            editor.isRemovingExercise ||
            editor.isRestoringExercise ||
            editor.isReloadingLatest ||
            editor.hasPendingPublication ||
            editor.pendingCopy !== null ||
            editor.pendingRemoval !== null ||
            editor.pendingRestoration !== null
          }
        >
          Delete topic…
        </Button>
      </section>
    </main>
  )
}
