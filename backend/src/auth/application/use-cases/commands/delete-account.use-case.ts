import { Inject, Injectable } from '@nestjs/common';
import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import type { AccountDeletionPort } from '../../ports/outgoing/account-deletion.port';

export const ACCOUNT_DELETION_CONFIRMATION = 'DELETE MY ACCOUNT';

export interface DeleteAccountCommand {
  readonly userId: string;
  readonly confirmation: string;
}

@Injectable()
export class DeleteAccountUseCase {
  constructor(
    @Inject('AccountDeletionPort')
    private readonly accounts: AccountDeletionPort,
  ) {}

  async execute(command: DeleteAccountCommand): Promise<void> {
    if (command.confirmation !== ACCOUNT_DELETION_CONFIRMATION) {
      throw new BadRequestException('Type DELETE MY ACCOUNT to confirm account deletion');
    }
    await this.accounts.deleteAccount(command.userId);
  }
}
