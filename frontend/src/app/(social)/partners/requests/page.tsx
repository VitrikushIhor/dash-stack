import type { Metadata } from 'next'
import { ensureSocialChatEnabled } from '@/shared/lib/server'
import { RequestsPage } from '@/views/partners'

export const metadata: Metadata = { title: 'Requests' }

export const dynamic = 'force-dynamic'

export default function RequestsRoute() {
  ensureSocialChatEnabled()

  return <RequestsPage />
}
