import { ThrottlerModule } from '@nestjs/throttler';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from 'nestjs-prisma';
import { AuthModule } from '../../../../auth/auth.module';
import { LearningModule } from '../../../learning.module';
import { OpenLearningTestUseCase } from '../../../application/use-cases/open-learning-test.use-case';

@Global()
@Module({
  providers: [
    { provide: PrismaService, useValue: {} },
    { provide: ConfigService, useValue: new ConfigService() },
  ],
  exports: [PrismaService, ConfigService],
})
class TestInfrastructureModule {}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }])],
  exports: [ThrottlerModule],
})
class TestAuthModule {}

describe('LearningModule', () => {
  it('should_resolve_real_learning_providers_when_infrastructure_is_supplied', async () => {
    const module = await Test.createTestingModule({
      imports: [TestInfrastructureModule, LearningModule],
    })
      .overrideModule(AuthModule)
      .useModule(TestAuthModule)
      .compile();
    try {
      expect(module.get(OpenLearningTestUseCase)).toBeInstanceOf(OpenLearningTestUseCase);
    } finally {
      await module.close();
    }
  });
});
