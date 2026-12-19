import { DOCUMENT } from '@angular/common'
import { afterRenderEffect, inject } from '@angular/core'
import type { RequestStatus } from '../../../shared/state'

const DIALOG_SELECTOR = '[role=alertdialog]'
const ACTION_SELECTOR = '[data-slot=alert-dialog-action]'
const CANCEL_SELECTOR = '[data-slot=alert-dialog-cancel]'

/**
 * Retry, Reload and the final error state remove the focused button; this keeps focus inside the
 * open dialog, on the confirm button (busy or ready) or on Close when nothing is left to submit.
 * Call it in an injection context (a component constructor or field initialiser).
 */
export function keepFocusInRoleDialog(isShown: () => boolean, status: () => RequestStatus): void {
  const document = inject(DOCUMENT)
  afterRenderEffect(() => {
    if (!isShown() || status() === 'idle') return
    const dialog = document.querySelector<HTMLElement>(DIALOG_SELECTOR)
    if (dialog === null || dialog.contains(document.activeElement)) return
    const target =
      dialog.querySelector<HTMLElement>(ACTION_SELECTOR) ??
      dialog.querySelector<HTMLElement>(CANCEL_SELECTOR)
    target?.focus()
  })
}
