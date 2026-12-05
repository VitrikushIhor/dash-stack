import type { Metadata } from 'next'
import { CreateLearningTest } from '@/views/learning'

export const metadata: Metadata = { title: 'Create a Learning test' }

export default function NewLearningTestPage() {
  return <CreateLearningTest />
}
