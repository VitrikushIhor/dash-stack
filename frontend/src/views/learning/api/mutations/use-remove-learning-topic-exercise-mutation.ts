import { useMutation, useQueryClient } from '@tanstack/react-query'
import { learningQueryKeys } from '../learning-query-keys'
import { topicAuthoringApi } from '../topic-authoring-api'

export function useRemoveLearningTopicExercise(
  actorId: string,
  topicId: string
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: topicAuthoringApi.removeExercise,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: learningQueryKeys.topicDraft(actorId, topicId),
        }),
        queryClient.invalidateQueries({
          queryKey: learningQueryKeys.testCopySourcesForActor(actorId),
        }),
        queryClient.invalidateQueries({
          queryKey: learningQueryKeys.ownedTestLibraryForActor(actorId),
        }),
      ])
    },
  })
}
