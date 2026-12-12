import type { PreviewLearningTestLineageBlockImpactCommand } from '../commands/preview-learning-test-lineage-block-impact.command';
import type { LearningTestLineageImpactPreview } from '../dto/learning-test-lineage-impact-preview';

export interface LearningTestLineageImpactPreviewReaderPort {
  previewLineageBlockImpact(
    command: PreviewLearningTestLineageBlockImpactCommand,
  ): Promise<LearningTestLineageImpactPreview>;
}
