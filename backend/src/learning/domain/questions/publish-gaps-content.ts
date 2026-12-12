import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import type { GapsDraftContent, PublishedGapsContent } from './gaps.types';
import { validateGapsPublication } from './validate-gaps-publication';
import { GAP_MODE } from '../enums/gap-mode';

export function publishGapsContent(draft: GapsDraftContent): PublishedGapsContent {
  validateGapsPublication(draft);
  const gaps = draft.solution.gaps.map((solution) => {
    if (solution.mode === GAP_MODE.TEXT) return structuredClone(solution);
    if (!solution.correctOptionId?.trim()) {
      throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_ID_IS_REQUIRED);
    }
    return { ...solution, correctOptionId: solution.correctOptionId };
  });
  return structuredClone({ ...draft, solution: { gaps } });
}
