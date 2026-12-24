import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { type FieldTree } from '@angular/forms/signals'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowLeft, lucideEye, lucideLock, lucideRotateCw } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { ReasonField, StatePanel } from '../../../shared/ui'
import {
  FIND_CONTENT_PATH,
  TEST_REVIEW_COPY,
  type ReviewStateCopy,
  type ReviewViewState,
} from '../model'

type ReviewStateCopies = {
  readonly private: ReviewStateCopy
  readonly notFound: ReviewStateCopy
  readonly selfModeration: ReviewStateCopy
  readonly networkError: ReviewStateCopy
  readonly invalidContent: ReviewStateCopy
}

/**
 * The states a review page shows instead of its content: the reason gate, the private, not-found,
 * self-moderation, invalid-content and network-error panels. Both review pages render it with their
 * own state copy; the reason and retry copy is shared.
 */
@Component({
  selector: 'am-review-state-view',
  imports: [
    NgIcon,
    NgTemplateOutlet,
    RouterLink,
    HlmButton,
    HlmCardImports,
    ReasonField,
    StatePanel,
  ],
  providers: [provideIcons({ lucideArrowLeft, lucideEye, lucideLock, lucideRotateCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './review-state-view.html',
})
export class ReviewStateView {
  readonly state = input.required<ReviewViewState>()
  readonly states = input.required<ReviewStateCopies>()
  readonly reasonField = input.required<FieldTree<string>>()
  readonly reasonSubmitted = output<SubmitEvent>()
  readonly retry = output<void>()

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly findContentPath = FIND_CONTENT_PATH
}
