import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { GraphQLSchemaBuilderModule, GraphQLSchemaFactory } from '@nestjs/graphql';
import { lexicographicSortSchema, printSchema } from 'graphql';
import { format, resolveConfig } from 'prettier';
import { LearningJsonScalar } from '../presentation/graphql/learning-json.scalar';
import { LearningTestResolver } from '../presentation/graphql/learning-test.resolver';

export async function buildLearningGraphqlSchema(): Promise<string> {
  const app = await NestFactory.createApplicationContext(GraphQLSchemaBuilderModule, {
    logger: false,
    abortOnError: false,
  });

  try {
    const factory = app.get(GraphQLSchemaFactory);
    const schema = await factory.create([LearningTestResolver], [LearningJsonScalar]);
    return format(printSchema(lexicographicSortSchema(schema)), {
      ...(await resolveConfig(__filename)),
      parser: 'graphql',
    });
  } finally {
    await app.close();
  }
}
