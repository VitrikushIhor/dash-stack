'use client'

import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import { useLearningConfirmation } from '../model/use-learning-confirmation'
import type { LearningDraftView } from '../model/use-learning-draft-state'
import { useLearningEditor } from '../model/use-learning-editor'
import { LearningConfirmationDialog } from './learning-confirmation-dialog'
import { LearningGroupsEditor } from './learning-groups-editor'
import { LearningMetadataFields } from './learning-metadata-fields'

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
      <main className='mx-auto max-w-4xl space-y-4 p-6'>
        <LearningConfirmationDialog confirmation={confirmation} />
        <h1 className='text-2xl font-semibold'>Draft access unavailable</h1>
        <p role='alert'>{error}</p>
        <Button variant='outline' onClick={() => void reloadLatest()}>
          Check access and reload
        </Button>
      </main>
    )
  }
  return (
    <main className='mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6'>
      <LearningConfirmationDialog confirmation={confirmation} />
      <header className='flex flex-wrap items-center justify-between gap-4'>
        <div>
          <p className='text-muted-foreground text-sm'>Learning test · draft</p>
          <h1 className='text-3xl font-semibold'>Edit test</h1>
        </div>
        <div className='flex items-center gap-3'>
          <Button asChild variant='outline'>
            <Link
              prefetch={false}
              href={
                topicId
                  ? `/learning/topics/${encodeURIComponent(topicId)}/edit`
                  : `/learning/tests/${encodeURIComponent(testId)}`
              }
            >
              {topicId ? 'Back to topic' : 'View test'}
            </Link>
          </Button>
          <span role='status' className='text-muted-foreground text-sm'>
            {isReloadingLatest
              ? 'Loading latest draft…'
              : isSaving
                ? 'Saving…'
                : dirty
                  ? 'Unsaved changes'
                  : 'Saved'}
          </span>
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
        <p className='text-muted-foreground rounded-md border p-3 text-sm'>
          This exercise belongs to a topic. Save changes here; publish the
          exercise and manage its visibility from the topic editor.
        </p>
      )}
      {error && (
        <p
          role='alert'
          className='border-destructive/40 text-destructive rounded-md border p-3 text-sm'
        >
          {error}
        </p>
      )}
      {conflicted && (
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
            disabled={isReloadingLatest}
            onClick={() => void reloadLatest()}
          >
            Load latest draft
          </Button>
        </section>
      )}
      <fieldset disabled={isReloadingLatest} className='contents'>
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
      {publishIssues.length > 0 && (
        <section className='border-destructive/40 rounded-lg border p-4'>
          <h2 className='font-semibold'>
            Complete these items before publishing
          </h2>
          <ul className='mt-2 list-disc space-y-1 pl-5 text-sm'>
            {publishIssues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </section>
      )}
      {topicId === null && (
        <section className='flex flex-wrap items-end justify-between gap-4 rounded-xl border p-5'>
          <div>
            <h2 className='text-lg font-semibold'>Publish and access</h2>
            <p className='text-muted-foreground mt-1 text-sm'>
              Publishing uses the last saved version. Visibility changes apply
              immediately to published content.
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-3'>
            <Select
              disabled={hasPendingVisibility || isReloadingLatest}
              value={visibility}
              onValueChange={(value) => {
                if (
                  value === 'PRIVATE' ||
                  value === 'UNLISTED' ||
                  value === 'PUBLIC'
                )
                  setVisibility(value)
              }}
            >
              <SelectTrigger aria-label='Set visibility'>
                <SelectValue placeholder='Set visibility' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='PRIVATE'>Private</SelectItem>
                <SelectItem value='UNLISTED'>Unlisted</SelectItem>
                <SelectItem value='PUBLIC'>Public</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type='button'
              variant='outline'
              disabled={!canChangeVisibility}
              onClick={() => void changeVisibility()}
              aria-busy={isChangingVisibility}
            >
              {isChangingVisibility && (
                <Loader2 className='size-4 animate-spin' aria-hidden='true' />
              )}
              {isChangingVisibility
                ? 'Changing…'
                : hasPendingVisibility
                  ? 'Retry visibility change'
                  : 'Change visibility'}
            </Button>
            <Button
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
          </div>
        </section>
      )}
    </main>
  )
}
