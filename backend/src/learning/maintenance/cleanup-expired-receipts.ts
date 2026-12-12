import { LearningExpiredReceiptCleanupService } from '../infrastructure/maintenance/learning-expired-receipt-cleanup.service';
import { runLearningMaintenanceCommand } from './run-learning-maintenance-command';

runLearningMaintenanceCommand('LearningExpiredReceiptCleanupCommand', (app) =>
  app.get(LearningExpiredReceiptCleanupService).run(new Date()),
);
