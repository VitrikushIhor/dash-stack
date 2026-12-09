import type { AccountDeletionPort } from '../../../application/ports/outgoing/account-deletion.port';
import { DeleteAccountUseCase } from '../../../application/use-cases/commands/delete-account.use-case';
import { BadRequestException } from '../../../../common/exceptions/domain.exception';

describe('DeleteAccountUseCase', () => {
  let repository: jest.Mocked<AccountDeletionPort>;
  let useCase: DeleteAccountUseCase;

  beforeEach(() => {
    repository = { deleteAccount: jest.fn() };
    useCase = new DeleteAccountUseCase(repository);
  });

  it('should_delete_the_authenticated_account_after_explicit_confirmation', async () => {
    await useCase.execute({ userId: 'user-1', confirmation: 'DELETE MY ACCOUNT' });

    expect(repository.deleteAccount).toHaveBeenCalledWith('user-1');
  });

  it('should_reject_account_deletion_without_the_exact_confirmation', async () => {
    await expect(
      useCase.execute({ userId: 'user-1', confirmation: 'delete my account' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(repository.deleteAccount).not.toHaveBeenCalled();
  });
});
