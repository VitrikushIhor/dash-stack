import type { PreviewLearningTestLineageBlockImpactCommand } from '../../commands/content-moderation/preview-learning-test-lineage-block-impact.command';
import type { LearningTestLineageImpactPreview } from '../../dto/content-moderation/learning-test-lineage-impact-preview';

export interface LearningTestLineageImpactPreviewReaderPort {
  previewLineageBlockImpact(
    command: PreviewLearningTestLineageBlockImpactCommand,
  ): Promise<LearningTestLineageImpactPreview>;
}
