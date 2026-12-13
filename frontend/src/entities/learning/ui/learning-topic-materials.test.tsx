import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { learningTopicPlayerApi } from '../api/topic/player-api'
import { LearningTopicMaterials } from './learning-topic-materials'

vi.mock('../api/topic/player-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/topic/player-api')>()),
  learningTopicPlayerApi: { readTopicMedia: vi.fn() },
}))

describe('LearningTopicMaterials', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('should_render_formatted_text_lists_and_safe_external_links', () => {
    render(
      <LearningTopicMaterials
        topicId='topic-1'
        ticket='topic-ticket'
        content={[
          {
            type: 'heading',
            level: 1,
            content: [{ type: 'text', text: 'Predictions' }],
          },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Use ' },
              {
                type: 'text',
                text: 'will',
                marks: [{ type: 'bold' }],
              },
              { type: 'text', text: ' for a prediction. ' },
              {
                type: 'text',
                text: 'More examples',
                marks: [{ type: 'link', href: 'https://example.com/grammar' }],
              },
            ],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'I think he will win.' }],
                  },
                ],
              },
            ],
          },
        ]}
      />
    )

    expect(screen.getByRole('heading', { name: 'Predictions' })).toBeVisible()
    expect(screen.getByText('will').tagName).toBe('STRONG')
    expect(screen.getByRole('link', { name: 'More examples' })).toHaveAttribute(
      'rel',
      'noopener noreferrer'
    )
    expect(screen.getByText('I think he will win.')).toBeVisible()
  })

  it('should_explain_when_a_topic_image_cannot_be_loaded', () => {
    vi.mocked(learningTopicPlayerApi.readTopicMedia).mockRejectedValue(
      new Error('Media unavailable')
    )
    render(
      <LearningTopicMaterials
        topicId='topic-1'
        ticket='topic-ticket'
        content={[
          { type: 'figure', assetId: 'private-asset-id', caption: 'A chart' },
        ]}
      />
    )

    expect(screen.getByRole('status')).toHaveTextContent('Loading topic image')
    return waitFor(() =>
      expect(screen.getByRole('img', { name: 'A chart' })).toHaveTextContent(
        'Image preview is unavailable.'
      )
    )
  })

  it('should_not_request_a_topic_image_without_an_opening_ticket', () => {
    render(
      <LearningTopicMaterials
        topicId='topic-1'
        ticket={null}
        content={[
          { type: 'figure', assetId: 'private-asset-id', caption: 'A chart' },
        ]}
      />
    )

    expect(screen.getByRole('img', { name: 'A chart' })).toHaveTextContent(
      'Image preview is unavailable.'
    )
    expect(learningTopicPlayerApi.readTopicMedia).not.toHaveBeenCalled()
  })

  it('should_render_the_protected_image_and_release_its_object_url', async () => {
    vi.mocked(learningTopicPlayerApi.readTopicMedia).mockResolvedValue(
      new Blob(['image'], { type: 'image/png' })
    )
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:topic-chart')
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const { unmount } = render(
      <LearningTopicMaterials
        topicId='topic-1'
        ticket='topic-ticket'
        content={[
          { type: 'figure', assetId: 'private-asset-id', caption: 'A chart' },
        ]}
      />
    )

    expect(await screen.findByRole('img', { name: 'A chart' })).toHaveAttribute(
      'src',
      'blob:topic-chart'
    )
    expect(learningTopicPlayerApi.readTopicMedia).toHaveBeenCalledWith(
      'topic-1',
      'private-asset-id',
      'topic-ticket',
      expect.any(AbortSignal)
    )
    expect(screen.getByText('A chart')).toBeVisible()
    expect(screen.queryByText('private-asset-id')).not.toBeInTheDocument()

    unmount()
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:topic-chart'))
  })

  it('should_abort_a_pending_image_request_when_the_figure_unmounts', () => {
    let requestSignal: AbortSignal | undefined
    vi.mocked(learningTopicPlayerApi.readTopicMedia).mockImplementation(
      async (_topicId, _assetId, _ticket, signal) => {
        requestSignal = signal
        return new Promise<Blob>(() => {})
      }
    )
    const { unmount } = render(
      <LearningTopicMaterials
        topicId='topic-1'
        ticket='topic-ticket'
        content={[
          { type: 'figure', assetId: 'private-asset-id', caption: 'A chart' },
        ]}
      />
    )

    unmount()

    expect(requestSignal?.aborted).toBe(true)
  })
})
