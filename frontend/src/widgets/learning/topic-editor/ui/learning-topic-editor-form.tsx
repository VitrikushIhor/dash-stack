'use client'

import { useState } from 'react'
import { AlertCircle, Loader2, ShieldAlert } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import {
  LEARNING_PILL_TONE,
  LEARNING_STATE_CARD_HEADING,
  LearningConfirmationDialog,
  LearningStateCard,
  LearningVisibilityControl,
  VISIBILITY_CONTROL_LAYOUT,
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
    initialVisibility: initialDraft.visibility,
    loadAccessRevision: () =>
      loadLatest().then((latest) => latest?.accessRevision),
    requestConfirmation: confirmation.request,
    blocked: editor.isPublishing || editor.isReloadingLatest,
  })

  if (editor.accessDenied) {
    return (
      <main className='mx-auto max-w-2xl px-4 py-12 sm:px-8'>
        <LearningStateCard
          icon={ShieldAlert}
          tone={LEARNING_PILL_TONE.WARNING}
          heading={LEARNING_STATE_CARD_HEADING.H1}
          title='Draft access unavailable'
          description={editor.error ?? undefined}
          descriptionIsAlert
          actions={
            <Button
              variant='outline'
              disabled={editor.isReloadingLatest}
              onClick={() => void editor.checkAccessAndReload()}
            >
              {editor.isReloadingLatest
                ? 'Checking access…'
                : 'Check access and reload'}
            </Button>
          }
        />
      </main>
    )
  }

  return (
    <main className='mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8'>
      <LearningConfirmationDialog confirmation={confirmation} />
      <LearningTopicDeletionDialog
        deletion={deletion}
        discardsUnsavedChanges={editor.dirty}
      />
      {editor.conflicted && (
        <section className='border-destructive/40 bg-destructive/5 flex flex-wrap items-center gap-3 rounded-lg border p-4'>
          <AlertCircle
            className='text-destructive size-5 shrink-0'
            aria-hidden='true'
          />
          <div className='min-w-0 flex-1'>
            <h2 className='text-destructive font-semibold'>
              This draft changed elsewhere
            </h2>
            <p className='text-muted-foreground mt-1 text-sm'>
              Your local edits are still here. Load the latest draft only if you
              want to discard them.
            </p>
          </div>
          <Button
            type='button'
            variant='outline'
            className='border-destructive/40 text-destructive hover:text-destructive'
            disabled={editor.isReloadingLatest}
            onClick={editor.reloadLatest}
          >
            Load latest draft
          </Button>
        </section>
      )}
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
          className='border-destructive/40 bg-destructive/5 text-destructive rounded-lg border p-3 text-sm'
        >
          {editor.error}
        </p>
      )}

      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start'>
        <div className='min-w-0 space-y-6'>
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

          <section className='bg-card space-y-4 rounded-xl border p-5'>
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
              pendingRestorationTestId={
                editor.pendingRestoration?.testId ?? null
              }
              isRestoreLocked={(testId) => isRestoreLocked(editor, testId)}
              onRestore={editor.restoreExercise}
            />
          </section>
        </div>
        <aside className='space-y-4 lg:sticky lg:top-6'>
          <section className='bg-card space-y-4 rounded-xl border p-4'>
            <div>
              <h2 className='text-lg font-semibold'>Publish topic</h2>
              <p className='text-muted-foreground mt-1 text-sm'>
                Publishing applies the saved materials and exercise order.
                Learners cannot see this draft. Visibility changes apply
                immediately to the published topic.
              </p>
            </div>
            <Button
              className='w-full'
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
            <div className='border-t pt-4'>
              <LearningVisibilityControl
                layout={VISIBILITY_CONTROL_LAYOUT.STACKED}
                visibility={access.visibility}
                onVisibilityChange={access.setVisibility}
                selectDisabled={access.hasPendingVisibility}
                canChangeVisibility={access.canChangeVisibility}
                isChangingVisibility={access.isChangingVisibility}
                hasPendingVisibility={access.hasPendingVisibility}
                onChangeVisibility={access.changeVisibility}
              />
            </div>
          </section>
          <section className='border-destructive/40 bg-card space-y-3 rounded-xl border p-4'>
            <div>
              <h2 className='text-destructive font-semibold'>Delete topic</h2>
              <p className='text-muted-foreground mt-1 text-sm'>
                Choose whether its exercises should remain private or be
                deleted. Independent copies in other topics are unaffected.
              </p>
            </div>
            <Button
              className='w-full'
              type='button'
              variant='destructive'
              onClick={deletion.open}
              disabled={isDeletionLocked(editor) || isUploadingMedia}
            >
              Delete topic…
            </Button>
          </section>
        </aside>
      </div>
    </main>
  )
}
