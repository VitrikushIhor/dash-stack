import { InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

export const PRESENTATION_ALGORITHM = {
  V1: 'v1',
} as const;

export type PresentationAlgorithm =
  (typeof PRESENTATION_ALGORITHM)[keyof typeof PRESENTATION_ALGORITHM];

const CURRENT_PRESENTATION_ALGORITHM: PresentationAlgorithm = PRESENTATION_ALGORITHM.V1;
const SEED_ALGORITHM_SEPARATOR = ':';
const SUPPORTED_ALGORITHMS: ReadonlySet<string> = new Set(Object.values(PRESENTATION_ALGORITHM));

export function formatPresentationSeed(randomPart: string): string {
  return `${CURRENT_PRESENTATION_ALGORITHM}${SEED_ALGORITHM_SEPARATOR}${randomPart}`;
}

// Seeds stored before algorithms were versioned have no prefix and were shuffled with v1.
export function presentationAlgorithmOf(seed: string): PresentationAlgorithm {
  const separatorIndex = seed.indexOf(SEED_ALGORITHM_SEPARATOR);
  if (separatorIndex === -1) return PRESENTATION_ALGORITHM.V1;
  const prefix = seed.slice(0, separatorIndex);
  if (!isPresentationAlgorithm(prefix)) {
    throw new InternalErrorException(LEARNING_ERRORS.UNSUPPORTED_PRESENTATION_VERSION);
  }
  return prefix;
}

function isPresentationAlgorithm(value: string): value is PresentationAlgorithm {
  return SUPPORTED_ALGORITHMS.has(value);
}
