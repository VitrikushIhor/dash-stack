import { LearningExpiredAttemptCleanupService } from '../infrastructure/maintenance/learning-expired-attempt-cleanup.service';
import { runLearningMaintenanceCommand } from './run-learning-maintenance-command';

runLearningMaintenanceCommand('LearningExpiredAttemptCleanupCommand', (app) =>
  app.get(LearningExpiredAttemptCleanupService).run(new Date()),
);
