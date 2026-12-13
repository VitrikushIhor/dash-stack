import type { z } from 'zod'
import { GraphqlApiError, executeGraphqlOperation } from '@/shared/api/graphql'
import type { TypedDocumentString } from './generated/graphql'

export class LearningApiError extends GraphqlApiError {
  constructor(message: string, code?: string, status?: number) {
    super(message, code, status)
    this.name = 'LearningApiError'
  }
}

const LEARNING_TRANSPORT = {
  endpoint: '/api/learning/graphql',
  serviceName: 'Learning',
  createError: (message: string, code?: string, status?: number) =>
    new LearningApiError(message, code, status),
}

export function executeLearningOperation<
  TData,
  TVariables,
  TParsed extends NoInfer<TData>,
>(
  operation: TypedDocumentString<TData, TVariables>,
  variables: NoInfer<TVariables>,
  schema: z.ZodType<TParsed>
): Promise<TParsed> {
  return executeGraphqlOperation(
    LEARNING_TRANSPORT,
    operation,
    variables,
    schema
  )
}
