'use client'

import { useRestoreFocus } from '@/shared/lib'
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
import { TOPIC_DELETION_CHOICE } from '@/entities/learning'
import type { useLearningTopicDeletion } from '../model/use-learning-topic-deletion'

export type TopicDeletion = ReturnType<typeof useLearningTopicDeletion>

const RADIO_CARD_CLASS_NAME =
  'has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/10 flex items-start gap-3 rounded-md border-2 px-4 py-3'
const KEEP_PRIVATE_ID = 'learning-topic-delete-keep-private'
const DELETE_EXERCISES_ID = 'learning-topic-delete-delete-exercises'

export function LearningTopicDeletionDialogContent({
  deletion,
  discardsUnsavedChanges,
}: {
  readonly deletion: TopicDeletion
  readonly discardsUnsavedChanges: boolean
}) {
  const restoreFocus = useRestoreFocus()
  return (
    <AlertDialog open={deletion.isOpen} onOpenChange={deletion.changeOpen}>
      <AlertDialogContent {...restoreFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this topic?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className='block'>
              This removes the topic from your library. Original tests and
              copies in other topics are independent and will not be changed.
            </span>
            {discardsUnsavedChanges && (
              <span className='mt-2 block'>
                Unsaved changes to this topic will be discarded.
              </span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <RadioGroup
          aria-label='What should happen to this topic’s exercises?'
          value={deletion.choice}
          onValueChange={deletion.selectChoice}
          disabled={deletion.isChoiceLocked}
        >
          <div className={RADIO_CARD_CLASS_NAME}>
            <RadioGroupItem
              id={KEEP_PRIVATE_ID}
              value={TOPIC_DELETION_CHOICE.KEEP_PRIVATE}
            />
            <Label htmlFor={KEEP_PRIVATE_ID} className='flex-1 cursor-pointer'>
              Keep exercises private in my library
            </Label>
          </div>
          <div className={RADIO_CARD_CLASS_NAME}>
            <RadioGroupItem
              id={DELETE_EXERCISES_ID}
              value={TOPIC_DELETION_CHOICE.DELETE}
            />
            <Label
              htmlFor={DELETE_EXERCISES_ID}
              className='flex-1 cursor-pointer'
            >
              Delete the topic exercises too
            </Label>
          </div>
        </RadioGroup>
        {deletion.error && (
          <p role='alert' className='text-destructive text-sm'>
            {deletion.error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deletion.isPending}>
            Cancel
          </AlertDialogCancel>
          <Button
            type='button'
            variant='destructive'
            onClick={() => void deletion.confirm()}
            disabled={deletion.isPending}
            aria-busy={deletion.isPending}
          >
            {deletion.isPending ? 'Deleting…' : 'Delete topic'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
