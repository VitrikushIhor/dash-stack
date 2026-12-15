'use client'

import { UrlConfirmDialog } from '@/shared/ui/url-confirm-dialog'
import {
  LEARNING_CONFIRMATION_QUERY_KEY,
  type useLearningConfirmation,
} from '../model/use-learning-confirmation'

const DESTRUCTIVE_ACTIONS: ReadonlySet<string | undefined> = new Set([
  'remove-group',
  'remove-question',
])

function isDestructive(action: string | undefined): boolean {
  return DESTRUCTIVE_ACTIONS.has(action)
}

export function LearningConfirmationDialog({
  confirmation,
}: {
  confirmation: ReturnType<typeof useLearningConfirmation>
}) {
  return (
    <UrlConfirmDialog.Root
      queryKey={LEARNING_CONFIRMATION_QUERY_KEY}
      enabled={confirmation.isOpen}
      handleConfirm={confirmation.confirm}
      onClose={confirmation.cancel}
      destructive={isDestructive(confirmation.pending?.action)}
    >
      <UrlConfirmDialog.Header>
        <UrlConfirmDialog.Title>
          {confirmation.pending?.title ?? 'Confirm action'}
        </UrlConfirmDialog.Title>
        <UrlConfirmDialog.Description>
          {confirmation.pending?.description}
        </UrlConfirmDialog.Description>
      </UrlConfirmDialog.Header>
    </UrlConfirmDialog.Root>
  )
}
