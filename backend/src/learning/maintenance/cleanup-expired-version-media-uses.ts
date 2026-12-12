import { LearningExpiredVersionMediaUseCleanupService } from '../infrastructure/maintenance/learning-expired-version-media-use-cleanup.service';
import { runLearningMaintenanceCommand } from './run-learning-maintenance-command';

runLearningMaintenanceCommand('LearningExpiredVersionMediaUseCleanupCommand', (app) =>
  app.get(LearningExpiredVersionMediaUseCleanupService).run(new Date()),
);
