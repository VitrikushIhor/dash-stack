import type { Response } from 'express';
import { IssueServiceTokenUseCase } from '../../../application/use-cases/commands/issue-service-token.use-case';
import { GetServiceTokenKeysUseCase } from '../../../application/use-cases/queries/get-service-token-keys.use-case';
import { ServiceTokenController } from '../../../presentation/controllers/service-token.controller';

describe('ServiceTokenController', () => {
  it('should_not_mark_a_failed_key_set_response_as_cacheable', () => {
    const failure = new Error('Keys are not configured');
    const signer = {
      sign: jest.fn(),
      getPublicKeys: jest.fn(() => {
        throw failure;
      }),
    };
    const response = { setHeader: jest.fn() };
    const controller = new ServiceTokenController(
      {} as IssueServiceTokenUseCase,
      new GetServiceTokenKeysUseCase(signer),
    );

    expect(() => controller.keys(response as unknown as Response)).toThrow(failure);
    expect(response.setHeader).not.toHaveBeenCalled();
  });
});
