import { type BlockLineageErrorState } from '../model'

export type BlockLineageForm = { reason: string; acknowledge: boolean }

export const DIALOG_SELECTOR = '[role=alertdialog]'

export const ACTION_SELECTOR = '[data-slot=alert-dialog-action]'

export const CANCEL_SELECTOR = '[data-slot=alert-dialog-cancel]'

/** Failed states with nothing left to submit: the dialog shows the error and "Close" only. */
export const FINAL_ERROR_STATES: ReadonlySet<BlockLineageErrorState> = new Set([
  'already-blocked',
  'role-required',
  'not-found',
])
