import { Field, Float, GraphQLISODateTime, ID, Int, ObjectType } from '@nestjs/graphql';
import type {
  LearningOwnedTopicLibraryItem,
  LearningOwnedTopicLibraryPage,
} from '../../application/ports/catalog/learning-owned-topic-library.reader.port';
import { LearningTestVisibilityGraphqlEnum } from './learning-test.graphql.dto';

@ObjectType('LearningOwnedTopicLibraryItem')
export class LearningOwnedTopicLibraryItemGraphqlDto implements LearningOwnedTopicLibraryItem {
  @Field(() => ID)
  topicId!: string;

  @Field()
  title!: string;

  @Field()
  description!: string;

  @Field(() => String, { nullable: true })
  englishLevel!: LearningOwnedTopicLibraryItem['englishLevel'];

  @Field(() => LearningTestVisibilityGraphqlEnum)
  visibility!: LearningOwnedTopicLibraryItem['visibility'];

  @Field(() => GraphQLISODateTime, { nullable: true })
  publishedAt!: Date | null;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;

  @Field(() => Float)
  pageOpenCount!: number;
}

@ObjectType('LearningOwnedTopicLibraryPage')
export class LearningOwnedTopicLibraryPageGraphqlDto implements LearningOwnedTopicLibraryPage {
  @Field(() => [LearningOwnedTopicLibraryItemGraphqlDto])
  items!: readonly LearningOwnedTopicLibraryItemGraphqlDto[];

  @Field(() => Float)
  totalCount!: number;

  @Field(() => Int)
  page!: number;

  @Field(() => Int)
  pageSize!: number;
}
