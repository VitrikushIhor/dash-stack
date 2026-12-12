import { LearningExpiredModerationEvidenceCleanupService } from '../infrastructure/maintenance/learning-expired-moderation-evidence-cleanup.service';
import { runLearningMaintenanceCommand } from './run-learning-maintenance-command';

runLearningMaintenanceCommand('LearningExpiredModerationEvidenceCleanupCommand', (app) =>
  app.get(LearningExpiredModerationEvidenceCleanupService).run(new Date()),
);
