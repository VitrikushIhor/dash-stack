import { Field, Float, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import type {
  LearningTestCopySource,
  LearningTestCopySourcesPage,
} from '../../application/ports/catalog/learning-test-copy-source.reader.port';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../domain/enums/learning-test-copy-snapshot';
import {
  LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER,
  LEARNING_TEST_COPY_SOURCE_SORT,
} from '../../domain/tests/learning-test-copy-source-search';

registerEnumType(LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER, {
  name: 'LearningTestCopySourceEnglishLevelFilter',
});
registerEnumType(LEARNING_TEST_COPY_SOURCE_SORT, { name: 'LearningTestCopySourceSort' });

@ObjectType('LearningTestCopySource')
export class LearningTestCopySourceGraphqlDto implements LearningTestCopySource {
  @Field(() => ID)
  testId!: string;

  @Field(() => LEARNING_TEST_COPY_SNAPSHOT)
  snapshot!: LearningTestCopySource['snapshot'];

  @Field(() => Int)
  revision!: number;

  @Field()
  title!: string;

  @Field()
  description!: string;

  @Field(() => String, { nullable: true })
  englishLevel!: LearningTestCopySource['englishLevel'];

  @Field()
  isOwnedByActor!: boolean;
}

@ObjectType('LearningTestCopySourcesPage')
export class LearningTestCopySourcesPageGraphqlDto implements LearningTestCopySourcesPage {
  @Field(() => [LearningTestCopySourceGraphqlDto])
  items!: readonly LearningTestCopySourceGraphqlDto[];

  @Field(() => Float)
  totalCount!: number;

  @Field(() => Int)
  page!: number;

  @Field(() => Int)
  pageSize!: number;
}
