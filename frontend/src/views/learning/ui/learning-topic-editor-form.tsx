'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import { useLearningConfirmation } from '../model/use-learning-confirmation'
import { useLearningTopicDeletion } from '../model/use-learning-topic-deletion'
import { useLearningTopicEditor } from '../model/use-learning-topic-editor'
import { useLearningTopicVisibility } from '../model/use-learning-topic-visibility'
import { LearningConfirmationDialog } from './learning-confirmation-dialog'
import { LearningTestCopySourcePicker } from './learning-test-copy-source-picker'
import { LearningTopicDeletionDialog } from './learning-topic-deletion-dialog'
import { LearningTopicExerciseList } from './learning-topic-exercise-list'
import { LearningTopicMaterialsEditor } from './learning-topic-materials-editor'
import { LearningTopicMetadataFields } from './learning-topic-metadata-fields'
import { LearningVisibilityControl } from './learning-visibility-control'

type TopicDraftView = Awaited<ReturnType<typeof topicAuthoringApi.getDraft>>
type TopicEditor = ReturnType<typeof useLearningTopicEditor>

function draftSaveStatus(
  editor: TopicEditor,
  isUploadingMedia: boolean
): string {
  if (isUploadingMedia) return 'Uploading image…'
  if (editor.isReloadingLatest) return 'Loading latest draft…'
  if (editor.isSaving) return 'Saving…'
  return editor.dirty ? 'Unsaved changes' : 'Saved'
}

function publishButtonLabel(editor: TopicEditor): string {
  if (editor.hasPendingPublication) return 'Retry publish'
  return editor.isPublishing ? 'Publishing…' : 'Publish saved version'
}

function isFormLocked(editor: TopicEditor): boolean {
  return [
    editor.isSaving,
    editor.isPublishing,
    editor.isReloadingLatest,
    editor.hasPendingPublication,
    editor.pendingRestoration !== null,
  ].some(Boolean)
}

function isReorderLocked(editor: TopicEditor): boolean {
  return [
    isFormLocked(editor),
    editor.isCopying,
    editor.isRemovingExercise,
    editor.accessDenied,
    editor.conflicted,
    editor.pendingCopy !== null,
    editor.pendingRemoval !== null,
  ].some(Boolean)
}

// A pending restore can only be retried for its own exercise; a new restore needs a
// saved draft.
function isRestoreLocked(editor: TopicEditor, testId: string): boolean {
  const pending = editor.pendingRestoration
  const blockedByRestoration =
    pending === null ? editor.dirty : pending.testId !== testId
  return [
    editor.isSaving,
    editor.isPublishing,
    editor.isReloadingLatest,
    editor.hasPendingPublication,
    editor.isCopying,
    editor.isRemovingExercise,
    editor.isRestoringExercise,
    editor.conflicted,
    editor.pendingCopy !== null,
    editor.pendingRemoval !== null,
    blockedByRestoration,
  ].some(Boolean)
}

function isCopyLocked(editor: TopicEditor): boolean {
  return [
    isFormLocked(editor),
    editor.conflicted,
    editor.pendingRemoval !== null,
  ].some(Boolean)
}

function isDeletionLocked(editor: TopicEditor): boolean {
  return [
    isFormLocked(editor),
    editor.isCopying,
    editor.isRemovingExercise,
    editor.isRestoringExercise,
    editor.pendingCopy !== null,
    editor.pendingRemoval !== null,
  ].some(Boolean)
}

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
  const [isUploadingMedia, setIsUploadingMedia] = useState(false)
  const confirmation = useLearningConfirmation()
  const editor = useLearningTopicEditor({
    topicId,
    initialDraft,
    loadLatest,
    requestConfirmation: confirmation.request,
  })
  const deletion = useLearningTopicDeletion({
    topicId,
    actorId,
    revision: editor.revision,
  })
  const access = useLearningTopicVisibility({
    topicId,
    initialAccessRevision: initialDraft.accessRevision,
    loadAccessRevision: () =>
      loadLatest().then((latest) => latest?.accessRevision),
    requestConfirmation: confirmation.request,
    blocked: editor.isPublishing || editor.isReloadingLatest,
  })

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
      <LearningTopicDeletionDialog
        deletion={deletion}
        discardsUnsavedChanges={editor.dirty}
      />
      <header className='flex flex-wrap items-center justify-between gap-4'>
        <div>
          <p className='text-muted-foreground text-sm'>
            Learning topic · draft
          </p>
          <h1 className='text-3xl font-semibold'>Edit topic</h1>
        </div>
        <div className='flex items-center gap-3'>
          <output className='text-muted-foreground text-sm'>
            {draftSaveStatus(editor, isUploadingMedia)}
          </output>
          <Button
            type='button'
            onClick={editor.save}
            disabled={!editor.canSave || isUploadingMedia}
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
            onClick={editor.reloadLatest}
          >
            Load latest draft
          </Button>
        </section>
      )}

      <fieldset
        disabled={isFormLocked(editor) || isUploadingMedia}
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
          onUploadStateChange={setIsUploadingMedia}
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
            disabled={isCopyLocked(editor)}
            pendingCopy={editor.pendingCopy?.source ?? null}
            exerciseCount={editor.exercises.length}
            isCopying={editor.isCopying}
            onCopy={editor.copyExercise}
          />
        </div>
        <LearningTopicExerciseList
          exercises={editor.exercises}
          pendingRemovalTestId={editor.pendingRemoval?.testId ?? null}
          isRemovingExercise={editor.isRemovingExercise}
          onRemove={editor.removeExercise}
          exerciseOrder={editor.exerciseOrder}
          reorderDisabled={isReorderLocked(editor)}
          onMove={editor.moveExercise}
          pendingRestorationTestId={editor.pendingRestoration?.testId ?? null}
          isRestoreLocked={(testId) => isRestoreLocked(editor, testId)}
          onRestore={editor.restoreExercise}
        />
      </section>

      <section className='flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5'>
        <div>
          <h2 className='text-lg font-semibold'>Publish topic</h2>
          <p className='text-muted-foreground mt-1 text-sm'>
            Publishing applies the saved materials and exercise order. Learners
            cannot see this draft. Visibility changes apply immediately to the
            published topic.
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-3'>
          <LearningVisibilityControl
            visibility={access.visibility}
            onVisibilityChange={access.setVisibility}
            selectDisabled={access.hasPendingVisibility}
            canChangeVisibility={access.canChangeVisibility}
            isChangingVisibility={access.isChangingVisibility}
            hasPendingVisibility={access.hasPendingVisibility}
            onChangeVisibility={access.changeVisibility}
          />
          <Button
            type='button'
            disabled={!editor.canPublish || isUploadingMedia}
            onClick={editor.publish}
            aria-busy={editor.isPublishing}
          >
            {editor.isPublishing && (
              <Loader2 className='size-4 animate-spin' aria-hidden='true' />
            )}
            {publishButtonLabel(editor)}
          </Button>
        </div>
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
          onClick={deletion.open}
          disabled={isDeletionLocked(editor) || isUploadingMedia}
        >
          Delete topic…
        </Button>
      </section>
    </main>
  )
}
