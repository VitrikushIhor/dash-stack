'use client'

import { useState } from 'react'
import { ApiError } from '@/shared/api'
import { type ChatRequest } from '@/entities/chat-request'
import { type ClosedRequest, toClosedRequest } from './closed-request'

type UseAnswerOptions = {
  request: ChatRequest
  onClosed: (closed: ClosedRequest) => void
}

/** Sends an answer. `PendingButton` lets only one start at a time. A failure keeps the request, so the button tries again. */
export function useAnswer<Kind extends string>({
  request,
  onClosed,
}: UseAnswerOptions) {
  const [pending, setPending] = useState<Kind | null>(null)
  const [hasFailed, setHasFailed] = useState(false)

  const answer = async <T>(
    kind: Kind,
    send: (id: string) => Promise<T>,
    onDone: (result: T) => void
  ) => {
    setHasFailed(false)
    setPending(kind)
    try {
      onDone(await send(request.id))
    } catch (error) {
      const closed = toClosedRequest(request, error)
      if (closed) onClosed(closed)
      // The client of social-chat already opens the sign-in page after a 401.
      else setHasFailed(!(error instanceof ApiError && error.isUnauthorized))
    } finally {
      setPending(null)
    }
  }

  return { pending, hasFailed, answer }
}
