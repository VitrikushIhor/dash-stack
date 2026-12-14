import type { topicAuthoringApi } from '@/entities/learning'

export type CopySourcesPage = Awaited<
  ReturnType<typeof topicAuthoringApi.searchCopySources>
>
export type CopySource = CopySourcesPage['items'][number]
