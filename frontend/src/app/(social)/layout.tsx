import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NO_INDEX_ROBOTS, env } from '@/shared/config'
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
  if (!env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED) notFound()

  const { data: user } = await getCurrentUser()

  return (
    <div className='bg-muted/40 min-h-svh'>
      <LearningHeader user={user} />
      {children}
    </div>
  )
}
