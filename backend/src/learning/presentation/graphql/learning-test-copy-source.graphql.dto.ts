import { Field, Float, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import type {
  LearningTestCopySource,
  LearningTestCopySourcesPage,
} from '../../application/ports/learning-test-copy-source.reader.port';
import { LearningTestCopySnapshotGraphqlEnum } from './learning-topic.graphql.dto';

export const LearningTestCopySourceEnglishLevelFilterGraphqlEnum = {
  A1: 'A1',
  A2: 'A2',
  B1: 'B1',
  B2: 'B2',
  C1: 'C1',
  C2: 'C2',
  NONE: 'NONE',
} as const;
registerEnumType(LearningTestCopySourceEnglishLevelFilterGraphqlEnum, {
  name: 'LearningTestCopySourceEnglishLevelFilter',
});

export const LearningTestCopySourceSortGraphqlEnum = {
  NEWEST: 'NEWEST',
  MOST_VIEWED: 'MOST_VIEWED',
  TITLE: 'TITLE',
} as const;
registerEnumType(LearningTestCopySourceSortGraphqlEnum, {
  name: 'LearningTestCopySourceSort',
});

@ObjectType('LearningTestCopySource')
export class LearningTestCopySourceGraphqlDto implements LearningTestCopySource {
  @Field(() => ID)
  testId!: string;

  @Field(() => LearningTestCopySnapshotGraphqlEnum)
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
