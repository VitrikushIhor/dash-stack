import { Field, Float, GraphQLISODateTime, ID, Int, ObjectType } from '@nestjs/graphql';
import type {
  LearningOwnedTestLibraryItem,
  LearningOwnedTestLibraryPage,
} from '../../application/ports/catalog/learning-owned-test-library.reader.port';
import { LearningTestVisibilityGraphqlEnum } from './learning-test.graphql.dto';

@ObjectType('LearningOwnedTestLibraryItem')
export class LearningOwnedTestLibraryItemGraphqlDto implements LearningOwnedTestLibraryItem {
  @Field(() => ID)
  testId!: string;

  @Field()
  title!: string;

  @Field()
  description!: string;

  @Field(() => String, { nullable: true })
  englishLevel!: LearningOwnedTestLibraryItem['englishLevel'];

  @Field(() => LearningTestVisibilityGraphqlEnum, { nullable: true })
  visibility!: LearningOwnedTestLibraryItem['visibility'];

  @Field(() => GraphQLISODateTime, { nullable: true })
  publishedAt!: Date | null;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;

  @Field(() => Float)
  pageOpenCount!: number;
}

@ObjectType('LearningOwnedTestLibraryPage')
export class LearningOwnedTestLibraryPageGraphqlDto implements LearningOwnedTestLibraryPage {
  @Field(() => [LearningOwnedTestLibraryItemGraphqlDto])
  items!: readonly LearningOwnedTestLibraryItemGraphqlDto[];

  @Field(() => Float)
  totalCount!: number;

  @Field(() => Int)
  page!: number;

  @Field(() => Int)
  pageSize!: number;
}
