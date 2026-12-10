import type { Metadata } from 'next'
import { LearningPlatformAuditPage } from '@/views/learning'

export const metadata: Metadata = { title: 'Learning platform audit' }

export default function LearningPlatformAuditRoute() {
  return <LearningPlatformAuditPage />
}
