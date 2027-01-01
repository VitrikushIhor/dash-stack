import type { Metadata } from 'next'
import { ensureSocialChatEnabled } from '@/shared/lib/server'
import { LanguageProfilePage } from '@/views/partners'

export const metadata: Metadata = { title: 'Your language profile' }

export const dynamic = 'force-dynamic'

export default function LanguageProfileRoute() {
  ensureSocialChatEnabled()

  return <LanguageProfilePage />
}
