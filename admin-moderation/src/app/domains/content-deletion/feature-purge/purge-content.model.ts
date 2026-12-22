import { type PurgeKind } from '../model'

export type PurgeForm = {
  kind: PurgeKind
  targetId: string
  reason: string
  typedConfirmation: string
}

export type PurgeTarget = { kind: PurgeKind; targetId: string }

export const DIALOG_SELECTOR = '[role=alertdialog]'

export const ACTION_SELECTOR = '[data-slot=alert-dialog-action]'

export const CANCEL_SELECTOR = '[data-slot=alert-dialog-cancel]'

export const TARGET_ID_INPUT_ID = 'am-purge-target-id'

export const TYPED_CONFIRMATION_INPUT_ID = 'am-purge-typed-confirmation'

export const KIND_LABEL_ID = 'am-purge-kind'

export const DANGER_ZONE_TITLE_ID = 'am-purge-danger-zone'

export const RESOLVE_CASE_PATH = '/cases/resolve'
