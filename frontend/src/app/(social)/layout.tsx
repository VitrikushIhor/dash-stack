import type { Metadata } from 'next'
import { NO_INDEX_ROBOTS } from '@/shared/config'
import { ensureSocialChatEnabled } from '@/shared/lib/server'
import { getCurrentUser } from '@/entities/user/server'
import { LearningHeader } from '@/widgets/site-header'

export const metadata: Metadata = {
  title: {
    default: 'Partners | Dash Stack',
    template: '%s | Dash Stack',
  },
  robots: NO_INDEX_ROBOTS,
}

export default async function SocialLayout({
  children,
}: {
  children: React.ReactNode
}) {
  ensureSocialChatEnabled()

  const { data: user } = await getCurrentUser()

  return (
    <div className='bg-muted/40 min-h-svh'>
      <LearningHeader user={user} />
      {children}
    </div>
  )
}
