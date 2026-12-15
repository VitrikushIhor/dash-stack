import { getCurrentUser } from '@/entities/user/server'
import { LearningHeader } from '@/widgets/site-header'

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
