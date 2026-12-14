import type { PreviewLearningTestLineageBlockImpactCommand } from '../../commands/moderation/preview-learning-test-lineage-block-impact.command';
import type { LearningTestLineageImpactPreview } from '../../dto/moderation/learning-test-lineage-impact-preview';

export interface LearningTestLineageImpactPreviewReaderPort {
  previewLineageBlockImpact(
    command: PreviewLearningTestLineageBlockImpactCommand,
  ): Promise<LearningTestLineageImpactPreview>;
}
