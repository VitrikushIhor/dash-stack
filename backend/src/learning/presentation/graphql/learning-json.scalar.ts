import { Scalar, type CustomScalar } from '@nestjs/graphql';
import { valueFromASTUntyped, type ValueNode } from 'graphql';

@Scalar('LearningJSON')
export class LearningJsonScalar implements CustomScalar<unknown, unknown> {
  description = 'JSON input and output used by versioned learning content';

  serialize(value: unknown): unknown {
    return value;
  }

  parseValue(value: unknown): unknown {
    return value;
  }

  parseLiteral(valueNode: ValueNode, variables?: Record<string, unknown> | null): unknown {
    return valueFromASTUntyped(valueNode, variables);
  }
}
