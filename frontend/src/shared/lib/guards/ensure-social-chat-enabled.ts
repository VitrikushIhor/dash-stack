import { notFound } from 'next/navigation'
import 'server-only'
import { env } from '@/shared/config/env'

/**
 * Every social page calls this before it reads anything. The check of the layout is not enough:
 * Next.js renders a page alongside its layout, and can render it without the layout.
 */
export function ensureSocialChatEnabled(): void {
  if (!env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED) notFound()
}
