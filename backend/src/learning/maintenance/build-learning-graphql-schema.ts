import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { GraphQLSchemaBuilderModule, GraphQLSchemaFactory } from '@nestjs/graphql';
import { lexicographicSortSchema, printSchema } from 'graphql';
import { format, resolveConfig } from 'prettier';
import { LearningJsonScalar } from '../presentation/graphql/learning-json.scalar';
import { LearningTestResolver } from '../presentation/graphql/learning-test.resolver';
import { LearningTopicResolver } from '../presentation/graphql/learning-topic.resolver';
import { LearningPlatformRoleResolver } from '../presentation/graphql/platform-administration/learning-platform-role.resolver';
import { LearningTestModerationResolver } from '../presentation/graphql/content-moderation/learning-test-moderation.resolver';
import { LearningTopicModerationResolver } from '../presentation/graphql/content-moderation/learning-topic-moderation.resolver';
import { LearningTestLineageModerationResolver } from '../presentation/graphql/content-moderation/learning-test-lineage-moderation.resolver';

export async function buildLearningGraphqlSchema(): Promise<string> {
  const app = await NestFactory.createApplicationContext(GraphQLSchemaBuilderModule, {
    logger: false,
    abortOnError: false,
  });

  try {
    const factory = app.get(GraphQLSchemaFactory);
    const schema = await factory.create(
      [
        LearningTestResolver,
        LearningTopicResolver,
        LearningPlatformRoleResolver,
        LearningTestModerationResolver,
        LearningTopicModerationResolver,
        LearningTestLineageModerationResolver,
      ],
      [LearningJsonScalar],
    );
    return format(printSchema(lexicographicSortSchema(schema)), {
      ...(await resolveConfig(__filename)),
      parser: 'graphql',
    });
  } finally {
    await app.close();
  }
}
