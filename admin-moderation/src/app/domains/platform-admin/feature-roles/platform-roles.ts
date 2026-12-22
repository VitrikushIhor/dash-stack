import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideRotateCw, lucideUser } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { PageHeader, StatePanel, TableSkeleton, VirtualTable } from '../../../shared/ui'
import { ChangeRoleStore, RevokeRoleStore, RolesStore } from '../data'
import { PLATFORM_ROLES_COPY, ROLES_STATE_COPY, type RoleReceipt, type RoleRow } from '../model'
import { ROLE_COLUMN_WIDTHS, RoleReceiptCard, roleColumns } from '../ui'
import { ChangeRoleDialog } from './change-role-dialog'
import { RevokeRoleDialog } from './revoke-role-dialog'
import type { ChangeRoleTarget } from './role-dialog-target'
import { ROW_HEIGHT, VISIBLE_ROWS, SKELETON_COLUMN_WIDTHS } from './platform-roles.model'

/**
 * Platform roles (`/roles`, `canManageRoles`, logic map §10.1–10.3, m17, m18). Opening the page
 * reads the first 50 assignments; more only on "Load more". "Assign role…", "Change role…" and
 * "Revoke…" open their Alert Dialogs; a success closes the dialog, updates the row in place and
 * shows the receipt above the table.
 *
 * Each write has its own store (`ChangeRoleStore`, `RevokeRoleStore`, one mutation per store),
 * provided here next to `RolesStore`, so all three die with the route.
 */
@Component({
  selector: 'am-platform-roles',
  imports: [
    NgIcon,
    HlmAlertImports,
    HlmButton,
    PageHeader,
    StatePanel,
    TableSkeleton,
    VirtualTable,
    RoleReceiptCard,
    ChangeRoleDialog,
    RevokeRoleDialog,
  ],
  providers: [
    RolesStore,
    ChangeRoleStore,
    RevokeRoleStore,
    provideIcons({ lucideRotateCw, lucideUser }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-[63.5rem] flex-col gap-5' },
  templateUrl: './platform-roles.html',
})
export class PlatformRoles {
  protected readonly store = inject(RolesStore)
  private readonly changeStore = inject(ChangeRoleStore)
  private readonly revokeStore = inject(RevokeRoleStore)

  protected readonly copy = PLATFORM_ROLES_COPY
  protected readonly states = ROLES_STATE_COPY
  protected readonly columnWidths = ROLE_COLUMN_WIDTHS
  protected readonly skeletonColumnWidths = SKELETON_COLUMN_WIDTHS
  protected readonly rowHeight = ROW_HEIGHT
  protected readonly columns = roleColumns({
    changeRole: (row) => this.openChange(row),
    revoke: (row) => this.openRevoke(row),
  })

  protected readonly viewportHeight = computed(
    () => Math.max(1, Math.min(this.store.itemCount(), VISIBLE_ROWS)) * ROW_HEIGHT
  )

  protected readonly changeDialogOpen = signal(false)
  protected readonly revokeDialogOpen = signal(false)
  private readonly assignSession = signal(0)
  private readonly changeRow = signal<RoleRow | null>(null)
  protected readonly changeTarget = computed((): ChangeRoleTarget => {
    const row = this.changeRow()
    return row === null
      ? { kind: 'assign', session: this.assignSession() }
      : { kind: 'change', row }
  })
  protected readonly revokeTarget = signal<RoleRow | null>(null)

  /** The latest success of either dialog (m18). */
  protected readonly receipt = signal<RoleReceipt | null>(null)

  private readonly receiptCard = viewChild('receiptCard', { read: ElementRef<HTMLElement> })

  constructor() {
    this.store.load()

    effect(() => {
      const receipt = this.changeStore.receipt()
      if (receipt === null) return
      untracked(() => {
        this.changeDialogOpen.set(false)
        if (this.changeRow() === null) {
          this.assignSession.update((session) => session + 1)
        }
        this.receipt.set(receipt)
      })
    })
    effect(() => {
      const receipt = this.revokeStore.receipt()
      if (receipt === null) return
      untracked(() => {
        this.revokeDialogOpen.set(false)
        this.receipt.set(receipt)
      })
    })
    afterRenderEffect(() => {
      this.receiptCard()?.nativeElement.focus()
    })
  }

  protected rowId(row: RoleRow): string {
    return row.userId
  }

  protected openAssign(): void {
    this.changeStore.dismissError()
    this.changeRow.set(null)
    this.changeDialogOpen.set(true)
  }

  private openChange(row: RoleRow): void {
    this.changeStore.dismissError()
    this.changeRow.set(row)
    this.changeDialogOpen.set(true)
  }

  private openRevoke(row: RoleRow): void {
    this.revokeStore.dismissError()
    this.revokeTarget.set(row)
    this.revokeDialogOpen.set(true)
  }

  /** "Reload" in a dialog after a revision conflict: close it and read page 1 again. */
  protected reloadAfterConflict(): void {
    this.changeDialogOpen.set(false)
    this.revokeDialogOpen.set(false)
    this.changeStore.dismissError()
    this.revokeStore.dismissError()
    this.store.reload()
  }
}
