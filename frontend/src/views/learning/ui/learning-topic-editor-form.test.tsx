import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LearningApiError } from '../api/learning-api'
import { topicAuthoringApi } from '../api/topic-authoring-api'
import type { LearningTopicDraft } from '../model/learning-topic-content.schema'
import { LearningTopicEditorForm } from './learning-topic-editor-form'

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const initialDraft: LearningTopicDraft = {
  topicId: 'topic-1',
  revision: 4,
  accessRevision: 1,
  content: {
    schemaVersion: 1,
    title: 'Initial topic',
    description: '',
    englishLevel: null,
    materials: {
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'heading',
          level: 2,
          content: [
            {
              type: 'text',
              text: 'Existing heading',
              marks: [{ type: 'bold' }],
            },
          ],
        },
      ],
    },
  },
  exercises: [],
}

function renderEditor() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  })
  return render(
    <NuqsTestingAdapter hasMemory>
      <QueryClientProvider client={queryClient}>
        <LearningTopicEditorForm
          topicId='topic-1'
          actorId='author-1'
          initialDraft={initialDraft}
          loadLatest={async () => initialDraft}
        />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  )
}

describe('LearningTopicEditorForm', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('should_save_explicitly_and_reuse_the_same_publication_ticket_after_an_uncertain_failure', async () => {
    const save = vi
      .spyOn(topicAuthoringApi, 'saveDraft')
      .mockResolvedValue({ topicId: 'topic-1', revision: 5 })
    const issueTicket = vi
      .spyOn(topicAuthoringApi, 'issuePublicationTicket')
      .mockResolvedValue({ ticket: 'topic-ticket', admissionDeadline: 123 })
    const publish = vi
      .spyOn(topicAuthoringApi, 'publish')
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce({ topicId: 'topic-1', versionNumber: 1 })
    renderEditor()

    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'Updated topic' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save).toHaveBeenCalledWith('topic-1', 4, {
      ...initialDraft.content,
      title: 'Updated topic',
    })
    await waitFor(() => expect(screen.getByText('Saved')).toBeInTheDocument())

    fireEvent.click(
      screen.getByRole('button', { name: 'Publish saved version' })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(publish).toHaveBeenCalledTimes(1))
    expect(issueTicket).toHaveBeenCalledWith('topic-1', 5)
    expect(publish).toHaveBeenLastCalledWith('topic-1', 5, 'topic-ticket')

    fireEvent.click(
      await screen.findByRole('button', { name: 'Retry publish' })
    )
    await waitFor(() => expect(publish).toHaveBeenCalledTimes(2))
    expect(issueTicket).toHaveBeenCalledTimes(1)
    expect(publish.mock.calls).toEqual([
      ['topic-1', 5, 'topic-ticket'],
      ['topic-1', 5, 'topic-ticket'],
    ])
  })

  it('should_retry_the_same_copy_after_an_authorization_failure_and_preserve_unsaved_materials', async () => {
    const source = {
      testId: 'source-1',
      snapshot: 'PUBLISHED' as const,
      revision: 3,
      title: 'Reusable public test',
      description: 'A short test description.',
      englishLevel: 'B1' as const,
      isOwnedByActor: false,
    }
    const search = vi
      .spyOn(topicAuthoringApi, 'searchCopySources')
      .mockResolvedValue({
        items: [source],
        totalCount: 1,
        page: 1,
        pageSize: 20,
      })
    const copy = vi
      .spyOn(topicAuthoringApi, 'copyExercise')
      .mockRejectedValueOnce(
        new LearningApiError('Sign in again to retry.', 'UNAUTHORIZED', 401)
      )
      .mockResolvedValue({ topicId: 'topic-1', testId: 'copy-1', revision: 5 })
    const save = vi
      .spyOn(topicAuthoringApi, 'saveDraft')
      .mockResolvedValue({ topicId: 'topic-1', revision: 6 })
    renderEditor()

    fireEvent.change(
      await screen.findByRole('textbox', { name: 'Text segment 1' }),
      {
        target: { value: 'Unsaved material text' },
      }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add exercise' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Copy to topic' })
    )

    await waitFor(() => expect(copy).toHaveBeenCalledOnce())
    expect(search).toHaveBeenCalledWith({
      search: '',
      englishLevel: null,
      sort: 'NEWEST',
      page: 1,
      pageSize: 20,
    })
    expect(copy).toHaveBeenCalledWith(
      'topic-1',
      source.testId,
      source.snapshot,
      source.revision,
      4,
      expect.any(String)
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Retry pending copy' })
    )
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(2))
    expect(copy.mock.calls[1]?.[5]).toBe(copy.mock.calls[0]?.[5])
    expect(await screen.findByText('Reusable public test')).toBeInTheDocument()
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    expect(save).toHaveBeenCalledWith('topic-1', 5, {
      ...initialDraft.content,
      materials: {
        ...initialDraft.content.materials,
        content: [
          {
            ...initialDraft.content.materials.content[0],
            content: [
              {
                type: 'text',
                text: 'Unsaved material text',
                marks: [{ type: 'bold' }],
              },
            ],
          },
        ],
      },
    })
  })

  it('should_keep_topic_draft_editable_when_the_copy_source_revision_changes', async () => {
    const originalSource = {
      testId: 'source-1',
      snapshot: 'PUBLISHED' as const,
      revision: 3,
      title: 'Reusable public test',
      description: 'A short test description.',
      englishLevel: 'B1' as const,
      isOwnedByActor: false,
    }
    const updatedSource = { ...originalSource, revision: 4 }
    const search = vi
      .spyOn(topicAuthoringApi, 'searchCopySources')
      .mockResolvedValueOnce({
        items: [originalSource],
        totalCount: 1,
        page: 1,
        pageSize: 20,
      })
      .mockResolvedValue({
        items: [updatedSource],
        totalCount: 1,
        page: 1,
        pageSize: 20,
      })
    const copy = vi
      .spyOn(topicAuthoringApi, 'copyExercise')
      .mockRejectedValueOnce(
        new LearningApiError(
          'Selected test version changed; reload before copying',
          'CONFLICT'
        )
      )
      .mockResolvedValue({ topicId: 'topic-1', testId: 'copy-1', revision: 5 })
    renderEditor()

    fireEvent.change(
      await screen.findByRole('textbox', { name: 'Text segment 1' }),
      { target: { value: 'Keep this local material' } }
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add exercise' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Copy to topic' })
    )

    await waitFor(() => expect(copy).toHaveBeenCalledOnce())
    expect(
      screen.queryByRole('heading', { name: 'This draft changed elsewhere' })
    ).not.toBeInTheDocument()
    await waitFor(() => expect(search).toHaveBeenCalledTimes(2))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Copy to topic' })
    )
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(2))
    expect(copy.mock.calls[1]?.[2]).toBe('PUBLISHED')
    expect(copy.mock.calls[1]?.[3]).toBe(4)
    expect(copy.mock.calls[1]?.[4]).toBe(4)
    expect(copy.mock.calls[1]?.[5]).not.toBe(copy.mock.calls[0]?.[5])
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
  })
})
