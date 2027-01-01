import type { Metadata } from 'next'
import { ensureSocialChatEnabled } from '@/shared/lib/server'
import { PartnerPage } from '@/views/partners'

// The name of the person stays out of the browser history.
export const metadata: Metadata = { title: 'Partner profile' }

export const dynamic = 'force-dynamic'

export default async function PartnerRoute({
  params,
}: {
  params: Promise<{ userId: string }>
}) {
  ensureSocialChatEnabled()

  const { userId } = await params

  return <PartnerPage userId={userId} />
}
