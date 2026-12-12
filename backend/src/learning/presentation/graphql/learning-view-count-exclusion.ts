import type { LearningGraphqlContext } from './learning-graphql-context';

const KNOWN_BOT_USER_AGENT =
  /bot|crawler|spider|slurp|preview|facebookexternalhit|whatsapp|telegram/i;

export function shouldExcludeFromLearningViewCount(context: LearningGraphqlContext): boolean {
  const purposeHeaders = [context.req.headers.purpose, context.req.headers['sec-purpose']].filter(
    (value): value is string => value !== undefined,
  );
  const isPrefetch = purposeHeaders.some((value) =>
    value.split(/[;,]/).some((purpose) => purpose.trim().toLowerCase() === 'prefetch'),
  );
  const userAgent = context.req.headers['user-agent'] ?? '';
  return isPrefetch || KNOWN_BOT_USER_AGENT.test(userAgent);
}
