import { useMutation, useQueryClient } from '@tanstack/react-query'
import { learningQueryKeys } from '../learning-query-keys'
import { topicAuthoringApi } from '../topic-authoring-api'

export function useCopyLearningTestToTopic(actorId: string, topicId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: topicAuthoringApi.copyTest,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: learningQueryKeys.topicDraft(actorId, topicId),
      })
    },
  })
}
