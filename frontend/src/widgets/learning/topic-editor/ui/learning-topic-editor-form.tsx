'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import {
  LearningConfirmationDialog,
  LearningVisibilityControl,
  useLearningConfirmation,
} from '@/entities/learning'
import {
  LearningTopicDeletionDialog,
  useLearningTopicDeletion,
} from '@/features/learning/delete-topic'
import {
  LearningTestCopySourcePicker,
  LearningTopicExerciseList,
  LearningTopicMaterialsEditor,
  LearningTopicMetadataFields,
  useLearningTopicEditor,
  useLearningTopicVisibility,
} from '@/features/learning/edit-topic'
import {
  type TopicDraftView,
  draftSaveStatus,
  isCopyLocked,
  isDeletionLocked,
  isFormLocked,
  isReorderLocked,
  isRestoreLocked,
  publishButtonLabel,
} from '../model/topic-editor-state'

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
