import {
  Field,
  Float,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import type {
  LearningTestCatalogItem,
  LearningTestCatalogPage,
} from '../../application/ports/learning-test-catalog.reader.port';

export const LearningTestCatalogEnglishLevelFilterGraphqlEnum = {
  A1: 'A1',
  A2: 'A2',
  B1: 'B1',
  B2: 'B2',
  C1: 'C1',
  C2: 'C2',
  NONE: 'NONE',
} as const;
registerEnumType(LearningTestCatalogEnglishLevelFilterGraphqlEnum, {
  name: 'LearningTestCatalogEnglishLevelFilter',
});

export const LearningTestCatalogSortGraphqlEnum = {
  NEWEST: 'NEWEST',
  MOST_VIEWED: 'MOST_VIEWED',
  TITLE: 'TITLE',
} as const;
registerEnumType(LearningTestCatalogSortGraphqlEnum, { name: 'LearningTestCatalogSort' });

@ObjectType('LearningTestCatalogItem')
export class LearningTestCatalogItemGraphqlDto implements LearningTestCatalogItem {
  @Field(() => ID)
  testId!: string;

  @Field()
  title!: string;

  @Field()
  description!: string;

  @Field(() => String, { nullable: true })
  englishLevel!: LearningTestCatalogItem['englishLevel'];

  @Field(() => GraphQLISODateTime)
  publishedAt!: Date;

  @Field(() => Float)
  pageOpenCount!: number;
}

@ObjectType('LearningTestCatalogPage')
export class LearningTestCatalogPageGraphqlDto implements LearningTestCatalogPage {
  @Field(() => [LearningTestCatalogItemGraphqlDto])
  items!: readonly LearningTestCatalogItemGraphqlDto[];

  @Field(() => Float)
  totalCount!: number;

  @Field(() => Int)
  page!: number;

  @Field(() => Int)
  pageSize!: number;
}
