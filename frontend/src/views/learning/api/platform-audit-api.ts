import { z } from 'zod'
import {
  LearningPlatformAuditEventsDocument,
  type LearningPlatformAuditEventsQueryVariables,
} from './generated/graphql'
import { executeLearningOperation } from './graphql-client'

const auditEventsPageSchema = z
  .object({
    events: z.array(
      z.object({
        id: z.string().min(1),
        actorKey: z.string().min(1),
        action: z.string().min(1),
        targetKind: z.string().min(1),
        targetId: z.string().min(1),
        reason: z.string(),
        occurredAt: z.string().datetime(),
        expiresAt: z.string().datetime(),
      })
    ),
    endCursor: z.string().min(1).nullable(),
    hasNextPage: z.boolean(),
  })
  .superRefine((page, context) => {
    if (page.hasNextPage && page.endCursor === null) {
      context.addIssue({
        code: 'custom',
        path: ['endCursor'],
        message: 'A next page requires a cursor.',
      })
    }
  })

export const platformAuditApi = {
  listPlatformAuditEvents: async (
    variables: LearningPlatformAuditEventsQueryVariables
  ) => {
    const result = await executeLearningOperation(
      LearningPlatformAuditEventsDocument,
      variables,
      z.object({ learningPlatformAuditEvents: auditEventsPageSchema })
    )
    return result.learningPlatformAuditEvents
  },
}
