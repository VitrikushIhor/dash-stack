import { LearningExpiredOpeningCleanupService } from '../infrastructure/maintenance/learning-expired-opening-cleanup.service';
import { runLearningMaintenanceCommand } from './run-learning-maintenance-command';

runLearningMaintenanceCommand('LearningExpiredOpeningCleanupCommand', (app) =>
  app.get(LearningExpiredOpeningCleanupService).run(new Date()),
);
