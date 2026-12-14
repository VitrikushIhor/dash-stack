import { type topicAuthoringApi } from '@/entities/learning'
import { type useLearningTopicEditor } from '@/features/learning/edit-topic'

export type TopicDraftView = Awaited<
  ReturnType<typeof topicAuthoringApi.getDraft>
>

type TopicEditor = ReturnType<typeof useLearningTopicEditor>

export function draftSaveStatus(
  editor: TopicEditor,
  isUploadingMedia: boolean
): string {
  if (isUploadingMedia) return 'Uploading image…'
  if (editor.isReloadingLatest) return 'Loading latest draft…'
  if (editor.isSaving) return 'Saving…'
  return editor.dirty ? 'Unsaved changes' : 'Saved'
}

export function publishButtonLabel(editor: TopicEditor): string {
  if (editor.hasPendingPublication) return 'Retry publish'
  return editor.isPublishing ? 'Publishing…' : 'Publish saved version'
}

export function isFormLocked(editor: TopicEditor): boolean {
  return [
    editor.isSaving,
    editor.isPublishing,
    editor.isReloadingLatest,
    editor.hasPendingPublication,
    editor.pendingRestoration !== null,
  ].some(Boolean)
}

export function isReorderLocked(editor: TopicEditor): boolean {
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
export function isRestoreLocked(editor: TopicEditor, testId: string): boolean {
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

export function isCopyLocked(editor: TopicEditor): boolean {
  return [
    isFormLocked(editor),
    editor.conflicted,
    editor.pendingRemoval !== null,
  ].some(Boolean)
}

export function isDeletionLocked(editor: TopicEditor): boolean {
  return [
    isFormLocked(editor),
    editor.isCopying,
    editor.isRemovingExercise,
    editor.isRestoringExercise,
    editor.pendingCopy !== null,
    editor.pendingRemoval !== null,
  ].some(Boolean)
}
