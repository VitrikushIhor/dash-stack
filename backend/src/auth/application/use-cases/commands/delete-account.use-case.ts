import { Inject, Injectable } from '@nestjs/common';
import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { ACCOUNT_DELETION } from '../../../domain/constants/auth.constants';
import { AUTH_ERRORS } from '../../../domain/constants/auth-errors';
import type { DeleteAccountCommand } from '../../commands/delete-account.command';
import type { AccountDeletionPort } from '../../ports/outgoing/account-deletion.port';

@Injectable()
export class DeleteAccountUseCase {
  constructor(
    @Inject('AccountDeletionPort')
    private readonly accounts: AccountDeletionPort,
  ) {}

  async execute(command: DeleteAccountCommand): Promise<void> {
    if (command.confirmation !== ACCOUNT_DELETION.CONFIRMATION) {
      throw new BadRequestException(AUTH_ERRORS.ACCOUNT_DELETION_CONFIRMATION_REQUIRED);
    }
    await this.accounts.deleteAccount(command.userId);
  }
}
