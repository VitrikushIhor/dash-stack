import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import { FormField, disabled, form } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideArrowLeft,
  lucideBan,
  lucideCircleCheck,
  lucideEye,
  lucideRefreshCw,
} from '@ng-icons/lucide'
import { HlmButtonImports } from '@spartan-ng/helm/button'
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmToaster } from '@spartan-ng/helm/sonner'
import {
  ConfirmDialog,
  CopyId,
  DataTable,
  ReasonField,
  ReceiptCard,
  type ReceiptRow,
  ReviewSkeleton,
  StatePanel,
  type TableColumn,
  TableSkeleton,
  VirtualTable,
  flexRenderComponent,
} from '../../shared/ui'
import { validateAcknowledge, validateReason } from '../../shared/util'

type LineageRow = { title: string; testId: string }

const LINEAGE_ROWS: readonly LineageRow[] = [
  { title: 'Present perfect vs past simple', testId: '8f2c1a9e-4b1d-4c6e-9a0f-1d2e3f4a5b6c' },
  { title: 'Choose the right tense', testId: '9c30a6f1-7e2d-4f8a-b3c4-5d6e7f8a9b0c' },
  { title: 'Grammar practice B1', testId: 'b7e25d04-3c1a-4e9f-8d7c-6b5a4f3e2d1c' },
]

const LINEAGE_COLUMNS: TableColumn<LineageRow>[] = [
  { accessorKey: 'title', header: 'Title' },
  {
    id: 'testId',
    header: 'Test ID',
    cell: ({ row }) =>
      flexRenderComponent(CopyId, { inputs: { value: row.original.testId, label: 'Test ID' } }),
  },
]

const MANY_ROWS: readonly LineageRow[] = Array.from({ length: 200 }, (_, index) => ({
  title: `Generated test ${index + 1}`,
  testId: `row-${index + 1}`,
}))

const RECEIPT_ROWS: readonly ReceiptRow[] = [
  {
    label: 'Case ID',
    value: 'c7d20f4a-1e83-4b96-a2c5-90e1f3b7d6a8',
    isId: true,
    note: 'Save this ID: it is the only way to resolve the case later.',
  },
  { label: 'Affected tests', value: 48 },
  {
    label: 'Root lineage',
    value: '3e8b5d71-0c24-4f9a-b1e6-d27a48c09f35',
    isId: true,
    idLabel: 'Lineage ID',
  },
  { label: 'Scope revision', value: 17 },
]

/** Temporary AM1-T3 showcase on `/demo`; removed with the token demo in AM2-F1. */
@Component({
  selector: 'am-ui-kit-demo',
  imports: [
    FormField,
    NgIcon,
    HlmButtonImports,
    HlmCheckboxImports,
    HlmFieldImports,
    HlmToaster,
    ConfirmDialog,
    DataTable,
    ReasonField,
    ReceiptCard,
    ReviewSkeleton,
    StatePanel,
    TableSkeleton,
    VirtualTable,
  ],
  providers: [
    provideIcons({ lucideArrowLeft, lucideBan, lucideCircleCheck, lucideEye, lucideRefreshCw }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mx-auto mt-8 grid max-w-6xl gap-6 md:grid-cols-2' },
  template: `
    <am-state-panel
      kind="denied"
      title="Access denied"
      detail="Your account doesn’t have a moderation role. Ask a platform administrator."
    >
      <button hlmBtn type="button"><ng-icon name="lucideArrowLeft" />Back to Dash Stack</button>
    </am-state-panel>
    <am-state-panel
      kind="self-moderation"
      title="Another staff member must handle this"
      detail="You wrote this content or opened this case. Moderation of your own work isn’t allowed, for administrators too."
    >
      <button hlmBtn type="button" variant="outline" size="sm">
        <ng-icon name="lucideArrowLeft" />Back
      </button>
    </am-state-panel>
    <am-state-panel
      kind="not-found"
      title="Not found or not reviewable"
      detail="Check the link or ID. Only published content can be reviewed."
    >
      <button hlmBtn type="button" variant="outline" size="sm">
        <ng-icon name="lucideArrowLeft" />Back to Find content
      </button>
    </am-state-panel>
    <am-state-panel
      kind="network-error"
      title="Couldn’t reach the server"
      detail="Check your connection. Retrying is safe: nothing is applied twice."
    >
      <button hlmBtn type="button" size="sm"><ng-icon name="lucideRefreshCw" />Retry</button>
    </am-state-panel>

    <am-table-skeleton />
    <am-review-skeleton />

    <section class="bg-card ring-foreground/10 flex flex-col gap-3 rounded-xl p-6 ring-1">
      <h2 class="font-semibold">Private content needs a reason</h2>
      <am-reason-field [field]="reviewForm.reason" />
      <div>
        <button hlmBtn type="button"><ng-icon name="lucideEye" />Review with reason</button>
      </div>
    </section>

    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap gap-2">
        <button hlmBtn type="button" variant="destructive" (click)="openDialog(false)">
          Block lineage… (idle)
        </button>
        <button hlmBtn type="button" variant="outline" (click)="openDialog(true)">
          Block lineage… (submitting)
        </button>
        <button hlmBtn type="button" variant="outline" (click)="closeOnly.set(true)">
          Role error dialog
        </button>
      </div>
      <am-data-table
        caption="Tests in this lineage"
        [columns]="columns"
        [data]="rows"
        [getRowId]="rowId"
      />
    </div>

    <am-receipt-card class="md:col-span-2" title="Lineage blocked · 48 tests" [rows]="receiptRows">
      <button hlmBtn type="button" size="sm">
        <ng-icon name="lucideCircleCheck" />Resolve this case later…
      </button>
      <button hlmBtn type="button" variant="outline" size="sm">
        <ng-icon name="lucideArrowLeft" />Back to test review
      </button>
    </am-receipt-card>

    <am-virtual-table
      class="md:col-span-2"
      caption="Generated rows"
      [columns]="columns"
      [data]="manyRows"
      [getRowId]="rowId"
      [viewportHeight]="264"
    />

    <am-confirm-dialog
      [(open)]="dialogOpen"
      title="Block this lineage?"
      description="48 tests will be blocked for everyone, including their authors. Learners lose access immediately. Authors see a blocked notice, not the content."
      confirmLabel="Block lineage"
      submittingLabel="Blocking..."
      variant="destructive"
      [confirmDisabled]="!blockForm.acknowledge().value()"
      [submitting]="submitting()"
      (confirmed)="submitting.set(true)"
    >
      <am-reason-field
        [field]="blockForm.reason"
        hint="Shown in the audit log. 8–500 characters."
      />
      <hlm-field orientation="horizontal">
        <hlm-checkbox inputId="demo-acknowledge" [formField]="blockForm.acknowledge" />
        <label hlmFieldLabel for="demo-acknowledge">I understand this blocks 48 tests</label>
      </hlm-field>
      <ng-icon amConfirmDialogIcon name="lucideBan" />
    </am-confirm-dialog>

    <am-confirm-dialog [(open)]="closeOnly" title="Block this lineage?" cancelLabel="Close">
      <p amConfirmDialogAlert class="bg-destructive/10 text-destructive rounded-lg p-4 text-sm">
        You no longer have permission to block lineages.
      </p>
    </am-confirm-dialog>

    <hlm-toaster />
  `,
})
export class UiKitDemo {
  protected readonly columns = LINEAGE_COLUMNS
  protected readonly rows = LINEAGE_ROWS
  protected readonly manyRows = MANY_ROWS
  protected readonly receiptRows = RECEIPT_ROWS
  protected readonly rowId = (row: LineageRow): string => row.testId

  protected readonly dialogOpen = signal(false)
  protected readonly closeOnly = signal(false)
  protected readonly submitting = signal(false)

  private readonly reviewModel = signal({ reason: 'check' })
  protected readonly reviewForm = form(this.reviewModel, (path) => validateReason(path.reason))

  private readonly blockModel = signal({
    reason: 'Copied exam material distributed without permission (ticket 2291).',
    acknowledge: false,
  })
  protected readonly blockForm = form(this.blockModel, (path) => {
    validateReason(path.reason)
    validateAcknowledge(path.acknowledge)
    disabled(path.reason, () => this.submitting())
    disabled(path.acknowledge, () => this.submitting())
  })

  constructor() {
    this.reviewForm.reason().markAsTouched()
  }

  protected openDialog(submitting: boolean): void {
    this.submitting.set(submitting)
    this.blockModel.update((model) => ({ ...model, acknowledge: submitting }))
    this.dialogOpen.set(true)
  }
}
