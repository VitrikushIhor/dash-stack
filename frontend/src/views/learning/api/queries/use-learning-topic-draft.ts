import { useQuery } from '@tanstack/react-query'
import { learningQueryKeys } from '../learning-query-keys'
import { topicAuthoringApi } from '../topic-authoring-api'

export function useLearningTopicDraft(actorId: string | null, topicId: string) {
  return useQuery({
    queryKey: learningQueryKeys.topicDraft(actorId, topicId),
    queryFn: () => topicAuthoringApi.getDraft(topicId),
    enabled: actorId !== null && topicId.length > 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}
