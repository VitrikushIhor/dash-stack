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
  LearningOwnedTopicLibraryItem,
  LearningOwnedTopicLibraryPage,
  LearningTopicVisibility,
} from '../../application/ports/learning-owned-topic-library.reader.port';

export const LearningTopicVisibilityGraphqlEnum = {
  PRIVATE: 'PRIVATE',
  PUBLIC: 'PUBLIC',
  UNLISTED: 'UNLISTED',
} as const satisfies Record<LearningTopicVisibility, LearningTopicVisibility>;
registerEnumType(LearningTopicVisibilityGraphqlEnum, { name: 'LearningTopicVisibility' });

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

  @Field(() => LearningTopicVisibilityGraphqlEnum)
  visibility!: LearningTopicVisibility;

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
