import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  effect,
  model,
  output,
  signal,
  untracked,
} from '@angular/core'
import { disabled, form } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideUserMinus } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { ConfirmDialog, ReasonField } from '../../../shared/ui'
import { validateReason } from '../../../shared/util'
import { RevokeRoleStore } from '../data'
import {
  PLATFORM_ROLES_COPY,
  PLATFORM_ROLE_LABELS,
  normalizeRoleReason,
  shortUserId,
  type RoleRow,
} from '../model'
import { RoleErrorAlert } from '../ui'
import { keepFocusInRoleDialog } from './dialog-focus'

function rowKey(row: RoleRow | null): string {
  return row === null ? '' : `${row.userId}:${row.role}:${row.revision}`
}

/**
 * "Revoke…" (logic map §10.3, m18): the §10.3 sentence and a reason in the Alert Dialog. On the
 * signed-in user's own row the sentence says "(you)", a destructive warning says access ends at
 * once and the button reads "Revoke my role"; after the revoke the shell's access-loss flow runs.
 */
@Component({
  selector: 'am-revoke-role-dialog',
  imports: [NgIcon, HlmAlertImports, ConfirmDialog, ReasonField, RoleErrorAlert],
  providers: [provideIcons({ lucideCircleAlert, lucideUserMinus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <am-confirm-dialog
      variant="destructive"
      [open]="open()"
      [title]="copy.revokeTitle"
      [confirmLabel]="
        isFinal() ? undefined : isSelf() ? copy.confirmRevokeSelf : copy.confirmRevoke
      "
      [submittingLabel]="copy.submittingRevoke"
      [cancelLabel]="isFinal() ? copy.close : copy.cancel"
      [confirmDisabled]="target() === null || revokeForm().invalid()"
      [submitting]="store.isPending()"
      (openChange)="onOpenChange($event)"
      (confirmed)="confirm()"
    >
      @if (store.errorState(); as state) {
        <am-role-error-alert
          amConfirmDialogAlert
          [state]="state"
          (retry)="store.retry()"
          (reload)="reload.emit()"
        />
      }
      @if (target(); as row) {
        @if (!isFinal()) {
          <p class="text-sm">
            {{ copy.remove }} <strong>{{ labels[row.role] }}</strong> {{ copy.from }}
            <code class="font-mono text-xs">{{ short(row.userId) }}</code
            >{{ selfSuffix() }}? {{ copy.keepAccount }}
          </p>
          @if (isSelf()) {
            <div hlmAlert class="bg-destructive/10 border-destructive/20">
              <ng-icon class="text-destructive" name="lucideCircleAlert" aria-hidden="true" />
              <p hlmAlertTitle class="text-destructive font-semibold">
                {{ copy.revokeSelfTitle }}
              </p>
              <p hlmAlertDescription class="text-foreground text-[0.8125rem]">
                {{ copy.revokeSelfDetail }}
              </p>
            </div>
          }
          <am-reason-field [field]="revokeForm.reason" [hint]="copy.reasonHint" />
        }
      }
      <ng-icon amConfirmDialogIcon name="lucideUserMinus" aria-hidden="true" />
    </am-confirm-dialog>
  `,
})
export class RevokeRoleDialog {
  protected readonly store = inject(RevokeRoleStore)

  readonly open = model(false)
  readonly target = input.required<RoleRow | null>()

  /** "Reload" after a revision conflict: the page reads the list again and closes the dialog. */
  readonly reload = output()

  protected readonly copy = PLATFORM_ROLES_COPY
  protected readonly labels = PLATFORM_ROLE_LABELS
  protected readonly short = shortUserId

  private readonly key = computed(() => rowKey(this.target()))
  private readonly formModel = signal({ reason: '' })
  protected readonly revokeForm = form(this.formModel, (path) => {
    validateReason(path.reason)
    disabled(path, () => this.store.isPending())
  })

  protected readonly isSelf = computed(() => this.target()?.isCurrentUser ?? false)
  protected readonly isFinal = computed(() => this.store.errorState() === 'admin-required')
  protected readonly selfSuffix = computed(() => (this.isSelf() ? ` ${this.copy.youSuffix}` : ''))

  constructor() {
    keepFocusInRoleDialog(this.open, this.store.status)
    // Another row starts with a fresh, untouched reason; reopening the same row keeps it.
    effect(() => {
      this.key()
      untracked(() => this.revokeForm().reset({ reason: '' }))
    })
  }

  protected onOpenChange(open: boolean): void {
    this.open.set(open)
    if (!open) this.store.dismissError()
  }

  protected confirm(): void {
    const row = this.target()
    if (row === null || this.revokeForm().invalid()) return
    this.store.revoke({
      targetUserId: row.userId,
      expectedRevision: row.revision,
      reason: normalizeRoleReason(this.formModel().reason),
    })
  }
}
