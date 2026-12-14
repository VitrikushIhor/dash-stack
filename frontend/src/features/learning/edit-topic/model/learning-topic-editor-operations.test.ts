import { describe, expect, it } from 'vitest'
import {
  type TopicEditorGuardInput,
  topicEditorGuards,
} from './learning-topic-editor-operations'

const idle: TopicEditorGuardInput = {
  dirty: false,
  operationPending: false,
  accessDenied: false,
  conflicted: false,
  hasPendingPublication: false,
  hasPendingCopy: false,
  hasPendingRemoval: false,
  hasPendingRestoration: false,
}

describe('topicEditorGuards', () => {
  describe('idle editor', () => {
    it('should_allow_publish_and_exercise_actions_when_nothing_is_pending', () => {
      expect(topicEditorGuards(idle)).toEqual({
        canSave: false,
        canPublish: true,
        copyBlocked: false,
        removalBlocked: false,
        restorationBlocked: false,
        hasUnfinishedWork: false,
      })
    })
  })

  describe('unsaved changes', () => {
    it('should_allow_save_but_block_publish_and_restore_when_dirty', () => {
      const guards = topicEditorGuards({ ...idle, dirty: true })

      expect(guards.canSave).toBe(true)
      expect(guards.canPublish).toBe(false)
      expect(guards.restorationBlocked).toBe(true)
      expect(guards.hasUnfinishedWork).toBe(true)
    })
  })

  describe('pending publication', () => {
    it('should_keep_publish_available_for_retry_and_block_save_and_copy', () => {
      const guards = topicEditorGuards({
        ...idle,
        dirty: true,
        hasPendingPublication: true,
      })

      expect(guards.canPublish).toBe(true)
      expect(guards.canSave).toBe(false)
      expect(guards.copyBlocked).toBe(true)
      expect(guards.removalBlocked).toBe(true)
    })
  })

  describe('conflict or access denial', () => {
    it('should_block_every_edit_when_the_draft_conflicts', () => {
      const guards = topicEditorGuards({
        ...idle,
        dirty: true,
        conflicted: true,
      })

      expect(guards.canSave).toBe(false)
      expect(guards.canPublish).toBe(false)
      expect(guards.removalBlocked).toBe(true)
      expect(guards.restorationBlocked).toBe(true)
    })

    it('should_block_save_and_publish_when_access_is_denied', () => {
      const guards = topicEditorGuards({
        ...idle,
        dirty: true,
        accessDenied: true,
      })

      expect(guards.canSave).toBe(false)
      expect(guards.canPublish).toBe(false)
    })
  })

  describe('pending exercise operations', () => {
    it('should_block_copy_when_a_removal_is_pending', () => {
      expect(
        topicEditorGuards({ ...idle, hasPendingRemoval: true }).copyBlocked
      ).toBe(true)
    })

    it('should_block_removal_and_restoration_when_a_copy_is_pending', () => {
      const guards = topicEditorGuards({ ...idle, hasPendingCopy: true })

      expect(guards.removalBlocked).toBe(true)
      expect(guards.restorationBlocked).toBe(true)
      expect(guards.hasUnfinishedWork).toBe(true)
    })

    it('should_report_unfinished_work_when_a_restoration_is_pending', () => {
      expect(
        topicEditorGuards({ ...idle, hasPendingRestoration: true })
          .hasUnfinishedWork
      ).toBe(true)
    })
  })
})
