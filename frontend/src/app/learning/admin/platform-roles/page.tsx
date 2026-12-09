import type { Metadata } from 'next'
import { LearningPlatformRoleManagementPage } from '@/views/learning'

export const metadata: Metadata = { title: 'Learning platform roles' }

export default function LearningPlatformRolesRoute() {
  return <LearningPlatformRoleManagementPage />
}
