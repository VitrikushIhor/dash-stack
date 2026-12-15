import type { Metadata } from 'next'
import { getCurrentUser } from '@/entities/user/server'
import { LearningHeader } from '@/widgets/site-header'

const LEARNING_DESCRIPTION =
  'Practise English with public tests and topics, or build your own.'

export const metadata: Metadata = {
  title: {
    default: 'Learning | Dash Stack',
    template: '%s | Dash Stack',
  },
  description: LEARNING_DESCRIPTION,
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    siteName: 'Dash Stack',
    title: 'Learning | Dash Stack',
    description: LEARNING_DESCRIPTION,
  },
  twitter: {
    card: 'summary',
    title: 'Learning | Dash Stack',
    description: LEARNING_DESCRIPTION,
  },
}

export default async function LearningLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { data: user } = await getCurrentUser()

  return (
    <div className='bg-muted/40 min-h-svh'>
      <LearningHeader user={user} />
      {children}
    </div>
  )
}
