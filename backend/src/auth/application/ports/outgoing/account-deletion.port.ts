export interface AccountDeletionPort {
  deleteAccount(userId: string): Promise<void>;
}
