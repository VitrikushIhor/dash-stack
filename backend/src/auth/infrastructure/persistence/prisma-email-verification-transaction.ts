import { Injectable } from '@nestjs/common';
import { TokenType } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { lockActiveUserByEmail } from '../../../common/persistence/lock-active-user';
import {
  CompleteEmailVerificationData,
  CompletedEmailVerification,
  EmailVerificationTransactionPort,
} from '../../application/ports/outgoing/email-verification-transaction.port';

@Injectable()
export class PrismaEmailVerificationTransaction implements EmailVerificationTransactionPort {
  constructor(private readonly prisma: PrismaService) {}

  async complete(data: CompleteEmailVerificationData): Promise<CompletedEmailVerification | null> {
    return this.prisma.$transaction(async (tx) => {
      const userId = await lockActiveUserByEmail(tx, data.email);
      if (userId === null) return null;

      const consumed = await tx.verificationToken.deleteMany({
        where: {
          id: data.tokenId,
          token: data.tokenHash,
          email: data.email,
          type: TokenType.EMAIL_VERIFICATION,
          expires: { gt: data.now },
        },
      });

      if (consumed.count !== 1) return null;

      const verified = await tx.user.updateMany({
        where: { id: userId, emailVerified: null },
        data: { emailVerified: data.now },
      });
      if (verified.count !== 1) return null;
      const session = await tx.authSession.create({
        data: {
          userId,
          credentialHash: data.credentialHash,
          expiresAt: data.sessionExpiresAt,
        },
        select: { id: true },
      });

      return { userId, sessionId: session.id };
    });
  }
}
