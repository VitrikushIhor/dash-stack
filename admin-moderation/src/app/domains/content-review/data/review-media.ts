import { httpResource } from '@angular/common/http'
import { computed, effect, signal, type Injector, type Signal } from '@angular/core'
import type { ReviewMediaStatus } from '../model'

/** One content image read for moderation (ARCHITECTURE.md §5.2 "Media"). */
export type ReviewMediaRequest = { assetId: string; topicId: string; reason: string | null }

export type ReviewMedia = {
  status: Signal<ReviewMediaStatus>
  /** Object URL of the loaded image; revoked when it changes or the owner is destroyed. */
  src: Signal<string | null>
}

/**
 * `POST /api/learning/media/:assetId/review/topics/:topicId` with `{ reason }`. The backend serves
 * moderation media per topic only (materials figures); test content has no images. The reason is
 * sent in the body, never in the URL, and only when one was submitted.
 */
export function reviewMediaUrl({ assetId, topicId }: ReviewMediaRequest): string {
  return `/api/learning/media/${encodeURIComponent(assetId)}/review/topics/${encodeURIComponent(topicId)}`
}

export function reviewMedia(
  request: () => ReviewMediaRequest | undefined,
  options?: { injector?: Injector }
): ReviewMedia {
  const image = httpResource.blob(
    () => {
      const current = request()
      if (current === undefined) return undefined
      return {
        url: reviewMediaUrl(current),
        method: 'POST',
        body: current.reason === null ? {} : { reason: current.reason },
      }
    },
    { injector: options?.injector }
  )

  const src = signal<string | null>(null)
  effect(
    (onCleanup) => {
      if (!image.hasValue()) {
        src.set(null)
        return
      }
      const url = URL.createObjectURL(image.value())
      src.set(url)
      onCleanup(() => URL.revokeObjectURL(url))
    },
    { injector: options?.injector }
  )

  return {
    src: src.asReadonly(),
    status: computed((): ReviewMediaStatus => {
      if (image.status() === 'error') return 'unavailable'
      return src() === null ? 'loading' : 'ready'
    }),
  }
}
