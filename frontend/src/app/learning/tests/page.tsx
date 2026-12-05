import type { Metadata } from 'next'
import { LearningTestsPage } from '@/views/learning'

export const metadata: Metadata = { title: 'Learning tests' }

export default function LearningTestsRoute() {
  return <LearningTestsPage />
}
