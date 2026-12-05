import type { Request } from 'express';
import type { AuthUser } from '@common/types/auth-user';

export type LearningGraphqlContext = {
  readonly req: Request & { user?: AuthUser };
};

export type AuthenticatedLearningGraphqlContext = {
  readonly req: Request & { user: AuthUser };
};
