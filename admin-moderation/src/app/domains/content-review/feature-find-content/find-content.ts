import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core'
import { FormField, form, validate } from '@angular/forms/signals'
import { Router } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideEye } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group'
import { PageHeader, ReasonField } from '../../../shared/ui'
import { validateOptionalReason } from '../../../shared/util'
import { RecentlyOpenedStore } from '../data'
import {
  CONTENT_KIND_LABELS,
  CONTENT_KINDS,
  CONTENT_REFERENCE_ERROR_COPY,
  FIND_CONTENT_COPY,
  parseContentReference,
  reviewNavigation,
  reviewNavigationState,
  type ContentReference,
  type RecentlyOpenedItem,
  FindContentModel,
  DEFAULT_KIND,
  toContentKind,
} from '../model'
import { RecentlyOpenedList, RecognisedReference } from '../ui'

/**
 * Find content (`/`, logic map §3, m01–m03). The API has no search or queue, so content is opened
 * by a pasted link or a bare ID. "Open review" goes to `/tests/:id` or `/topics/:id` (an exercise
 * link adds `?exercise=`); the optional reason travels in navigation state, never in the URL.
 * "Recently opened" is written by the review pages once the content has loaded, so an ID that does
 * not exist never lands in the list.
 */
@Component({
  selector: 'am-find-content',
  imports: [
    FormField,
    NgIcon,
    HlmButton,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    HlmToggleGroupImports,
    PageHeader,
    ReasonField,
    RecentlyOpenedList,
    RecognisedReference,
  ],
  providers: [RecentlyOpenedStore, provideIcons({ lucideCircleAlert, lucideEye })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-[63rem] flex-col gap-5' },
  templateUrl: './find-content.html',
})
export class FindContent {
  private readonly router = inject(Router)
  protected readonly recent = inject(RecentlyOpenedStore)

  protected readonly copy = FIND_CONTENT_COPY
  protected readonly kinds = CONTENT_KINDS
  protected readonly kindLabels = CONTENT_KIND_LABELS
  protected readonly openedAt = new Date()

  private readonly model = signal<FindContentModel>({
    reference: '',
    kind: DEFAULT_KIND,
    reason: '',
  })

  private readonly parsed = computed(() => {
    const { reference, kind } = this.model()
    return parseContentReference(reference, toContentKind(kind))
  })

  protected readonly findForm = form(this.model, (path) => {
    validate(path.reference, () => {
      const result = this.parsed()
      return result.ok
        ? undefined
        : { kind: 'contentReference', message: CONTENT_REFERENCE_ERROR_COPY[result.error] }
    })
    validateOptionalReason(path.reason)
  })

  protected readonly recognised = computed(() => {
    const result = this.parsed()
    return result.ok ? result.reference : null
  })
  protected readonly isEmpty = computed(() => this.model().reference.trim().length === 0)
  protected readonly showReferenceError = computed(() => {
    const state = this.findForm.reference()
    return state.touched() && state.invalid()
  })
  protected readonly referenceError = computed(
    () => this.findForm.reference().errors()[0]?.message ?? ''
  )

  constructor() {
    // A recognised link decides the type, so the bare-ID toggle shows it (m02).
    effect(() => {
      const reference = this.recognised()
      if (reference === null || !this.model().reference.includes('/')) return
      untracked(() => this.findForm.kind().value.set(reference.kind))
    })
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault()
    const state = this.findForm()
    state.markAsTouched()
    const reference = this.recognised()
    if (reference === null) {
      this.findForm.reference().focusBoundControl()
      return
    }
    if (this.findForm.reason().invalid()) {
      this.findForm.reason().focusBoundControl()
      return
    }
    this.open(reference, this.model().reason)
  }

  protected reopen(item: RecentlyOpenedItem): void {
    this.recent.add({ ...this.referenceOf(item), openedAt: new Date().toISOString() })
  }

  private open(reference: ContentReference, reason: string): void {
    const { commands, queryParams } = reviewNavigation(reference)
    void this.router.navigate(commands, { queryParams, state: reviewNavigationState(reason) })
  }

  private referenceOf({ kind, id, exerciseId }: RecentlyOpenedItem): ContentReference {
    return exerciseId === undefined ? { kind, id } : { kind, id, exerciseId }
  }
}
