import { Equals, IsString } from 'class-validator';
import { ACCOUNT_DELETION_CONFIRMATION } from '../../application/use-cases/commands/delete-account.use-case';

export class DeleteAccountDto {
  @IsString()
  @Equals(ACCOUNT_DELETION_CONFIRMATION)
  confirmation: string;
}
