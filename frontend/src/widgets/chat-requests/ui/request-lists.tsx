'use client'

import { useState } from 'react'
import { Button } from '@/shared/ui/core/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/core/tabs'
import {
  type ChatRequest,
  REQUEST_LIST,
  useRequestList,
} from '@/entities/chat-request'
import { type LanguageOption } from '@/entities/language-profile'
import {
  AnswerRequestActions,
  CancelRequestDialog,
  type ClosedRequest,
  ClosedRequestNotice,
} from '@/features/chat/answer-request'
import { REQUESTS_TAB, type RequestsTab } from '../model/search-params'
import { usePanelFocus } from '../model/use-panel-focus'
import { useRequestChanges } from '../model/use-request-changes'
import { useRequestsSearchParams } from '../model/use-search-params'
import { RequestList } from './request-list'

const TAB_TRIGGER_CLASS_NAME = 'px-4'

/** Without a number while it is unknown. */
function getTabLabel(label: string, count: number | undefined): string {
  return count === undefined ? label : `${label} (${count})`
}

export function RequestLists({
  languages,
}: {
  languages: readonly LanguageOption[]
}) {
  const [{ tab }, setParams] = useRequestsSearchParams()
  const incoming = useRequestList(REQUEST_LIST.INCOMING)
  const outgoing = useRequestList(REQUEST_LIST.OUTGOING)
  const { news, reload, handleChange, handleAnswered } = useRequestChanges()
  const [closed, setClosed] = useState<ClosedRequest | null>(null)
  const [cancelling, setCancelling] = useState<ChatRequest | null>(null)
  const { tabsRef, focusPanel } = usePanelFocus()

  const finishAnswer = ({ id }: ChatRequest) => {
    setClosed(null)
    setCancelling(null)
    handleAnswered(id)
    focusPanel()
  }

  const showClosed = (next: ClosedRequest) => {
    setCancelling(null)
    setClosed(next)
    handleAnswered(next.request.id)
  }

  const keepRequest = () => {
    const isListed = outgoing.requests?.some(({ id }) => id === cancelling?.id)
    setCancelling(null)
    // The other person has accepted in the meantime, and the button of the request is gone.
    if (!isListed) focusPanel()
  }

  const closedNotice = closed && (
    <ClosedRequestNotice
      closed={closed}
      onRefresh={() => {
        setClosed(null)
        reload()
        focusPanel()
      }}
    />
  )

  return (
    <>
      <Tabs
        ref={tabsRef}
        value={tab}
        onValueChange={(next) => {
          setClosed(null)
          void setParams({ tab: next as RequestsTab })
        }}
        className='gap-6'
      >
        <TabsList aria-label='Requests'>
          <TabsTrigger
            value={REQUESTS_TAB.RECEIVED}
            className={TAB_TRIGGER_CLASS_NAME}
          >
            {getTabLabel('Received', incoming.totalCount)}
          </TabsTrigger>
          <TabsTrigger
            value={REQUESTS_TAB.SENT}
            className={TAB_TRIGGER_CLASS_NAME}
          >
            {getTabLabel('Sent', outgoing.totalCount)}
          </TabsTrigger>
        </TabsList>
        <output className='sr-only'>{news}</output>
        <TabsContent value={REQUESTS_TAB.RECEIVED} className='space-y-3'>
          {closedNotice}
          <RequestList
            list={REQUEST_LIST.INCOMING}
            state={incoming}
            languages={languages}
            onFocusLost={focusPanel}
            renderActions={(request) => (
              <AnswerRequestActions
                request={request}
                onAccepted={handleChange}
                onDeclined={() => finishAnswer(request)}
                onClosed={showClosed}
              />
            )}
          />
        </TabsContent>
        <TabsContent value={REQUESTS_TAB.SENT} className='space-y-3'>
          {closedNotice}
          <RequestList
            list={REQUEST_LIST.OUTGOING}
            state={outgoing}
            languages={languages}
            onFocusLost={focusPanel}
            renderActions={(request) => (
              <div>
                <Button
                  variant='outline'
                  aria-label={`Cancel request to ${request.partner.displayName}`}
                  onClick={() => setCancelling(request)}
                >
                  Cancel request
                </Button>
              </div>
            )}
          />
        </TabsContent>
      </Tabs>
      {cancelling && (
        <CancelRequestDialog
          request={cancelling}
          onCancelled={() => finishAnswer(cancelling)}
          onClosed={showClosed}
          onKeep={keepRequest}
        />
      )}
    </>
  )
}
