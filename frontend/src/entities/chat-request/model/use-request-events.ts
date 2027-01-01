'use client'

import { useEffect, useRef } from 'react'
import { CHAT_HUB_STATUS, chatHub, useChatHub } from '@/shared/api/social-chat'
import {
  type AcceptedRequest,
  REQUEST_EVENT,
  type ReceivedRequest,
  acceptedRequestSchema,
  receivedRequestSchema,
} from './request-events'

type RequestEventHandlers = {
  onReceived: (request: ReceivedRequest) => void
  onAccepted: (request: AcceptedRequest) => void
  /** After every connection: events from the time without one are lost. */
  onConnected: () => void
}

/** Keeps the hub connection open and listens to changes of my requests. */
export function useRequestEvents(handlers: RequestEventHandlers): void {
  const status = useChatHub()
  const latest = useRef(handlers)

  // Before the other effects, so they call the handlers of this render.
  useEffect(() => {
    latest.current = handlers
  })

  useEffect(() => {
    const stopReceived = chatHub.on(REQUEST_EVENT.RECEIVED, (payload) => {
      const { data } = receivedRequestSchema.safeParse(payload)
      if (data) latest.current.onReceived(data)
    })
    const stopAccepted = chatHub.on(REQUEST_EVENT.ACCEPTED, (payload) => {
      const { data } = acceptedRequestSchema.safeParse(payload)
      if (data) latest.current.onAccepted(data)
    })

    return () => {
      stopReceived()
      stopAccepted()
    }
  }, [])

  useEffect(() => {
    if (status === CHAT_HUB_STATUS.CONNECTED) latest.current.onConnected()
  }, [status])
}
