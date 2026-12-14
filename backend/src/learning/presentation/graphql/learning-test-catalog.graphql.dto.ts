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
} from '../../application/ports/catalog/learning-test-catalog.reader.port';
import {
  LEARNING_TEST_CATALOG_LEVEL_FILTER,
  LEARNING_TEST_CATALOG_SORT,
} from '../../domain/tests/learning-test-catalog-search';

registerEnumType(LEARNING_TEST_CATALOG_LEVEL_FILTER, {
  name: 'LearningTestCatalogEnglishLevelFilter',
});
registerEnumType(LEARNING_TEST_CATALOG_SORT, { name: 'LearningTestCatalogSort' });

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
