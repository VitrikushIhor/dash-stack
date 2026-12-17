import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ROUTES } from '@/shared/config'
import {
  LearningApiError,
  type LearningTopicDraft,
  TOPIC_DELETION_CHOICE,
  learningMediaApi,
  learningQueryKeys,
  topicAuthoringApi,
} from '@/entities/learning'
import { LearningTopicEditorForm } from './learning-topic-editor-form'

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }))

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: routerPush }) }))

const initialDraft: LearningTopicDraft = {
  topicId: 'topic-1',
  revision: 4,
  accessRevision: 1,
  visibility: 'PRIVATE' as const,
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

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  })
}

function renderEditor({
  loadLatest = async () => initialDraft,
  draft = initialDraft,
  queryClient = createQueryClient(),
}: {
  loadLatest?: () => Promise<LearningTopicDraft | undefined>
  draft?: LearningTopicDraft
  queryClient?: QueryClient
} = {}) {
  return render(
    <NuqsTestingAdapter hasMemory>
      <QueryClientProvider client={queryClient}>
        <LearningTopicEditorForm
          topicId='topic-1'
          actorId='author-1'
          initialDraft={draft}
          loadLatest={loadLatest}
        />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  )
}

describe('LearningTopicEditorForm', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    routerPush.mockReset()
  })

  describe('visibility', () => {
    beforeEach(() => {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        configurable: true,
        value: vi.fn(),
      })
    })

    async function requestPublicVisibility() {
      fireEvent.click(screen.getByRole('combobox', { name: 'Set visibility' }))
      fireEvent.click(await screen.findByRole('option', { name: 'Public' }))
      fireEvent.click(screen.getByRole('button', { name: 'Change visibility' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    }

    it('should_show_the_current_topic_visibility_and_disable_changing_to_it', () => {
      renderEditor({ draft: { ...initialDraft, visibility: 'UNLISTED' } })

      expect(
        screen.getByRole('combobox', { name: 'Set visibility' })
      ).toHaveTextContent('Unlisted')
      expect(
        screen.getByRole('button', { name: 'Change visibility' })
      ).toBeDisabled()
    })

    it('should_change_topic_visibility_after_confirmation_with_the_access_revision', async () => {
      const issueTicket = vi
        .spyOn(topicAuthoringApi, 'issueVisibilityTicket')
        .mockResolvedValue({ ticket: 'ticket-1', admissionDeadline: 1 })
      const changeVisibility = vi
        .spyOn(topicAuthoringApi, 'changeVisibility')
        .mockResolvedValue({
          topicId: 'topic-1',
          visibility: 'PUBLIC',
          accessRevision: 2,
        })
      renderEditor()

      await requestPublicVisibility()

      await waitFor(() =>
        expect(changeVisibility).toHaveBeenCalledWith(
          'topic-1',
          1,
          'PUBLIC',
          'ticket-1'
        )
      )
      expect(issueTicket).toHaveBeenCalledWith('topic-1', 1, 'PUBLIC')
      expect(
        await screen.findByRole('button', { name: 'Change visibility' })
      ).toBeDisabled()
    })

    it('should_retry_a_failed_change_with_the_same_ticket', async () => {
      const issueTicket = vi
        .spyOn(topicAuthoringApi, 'issueVisibilityTicket')
        .mockResolvedValue({ ticket: 'ticket-1', admissionDeadline: 1 })
      const changeVisibility = vi
        .spyOn(topicAuthoringApi, 'changeVisibility')
        .mockRejectedValueOnce(new LearningApiError('Offline', 'NETWORK_ERROR'))
        .mockResolvedValueOnce({
          topicId: 'topic-1',
          visibility: 'PUBLIC',
          accessRevision: 2,
        })
      renderEditor()

      await requestPublicVisibility()
      fireEvent.click(
        await screen.findByRole('button', { name: 'Retry visibility change' })
      )

      await waitFor(() => expect(changeVisibility).toHaveBeenCalledTimes(2))
      expect(changeVisibility).toHaveBeenLastCalledWith(
        'topic-1',
        1,
        'PUBLIC',
        'ticket-1'
      )
      expect(issueTicket).toHaveBeenCalledOnce()
    })

    it('should_reload_the_access_revision_after_a_conflict', async () => {
      vi.spyOn(topicAuthoringApi, 'issueVisibilityTicket').mockRejectedValue(
        new LearningApiError('Topic access changed', 'CONFLICT')
      )
      const loadLatest = vi.fn(async () => ({
        ...initialDraft,
        accessRevision: 3,
      }))
      renderEditor({ loadLatest })

      await requestPublicVisibility()

      await waitFor(() => expect(loadLatest).toHaveBeenCalledOnce())
    })
  })

  it('should_confirm_topic_deletion_choice_and_explain_independent_copies', async () => {
    const deleteTopic = vi
      .spyOn(topicAuthoringApi, 'deleteTopic')
      .mockResolvedValue({
        topicId: 'topic-1',
        deletedAt: '2026-12-08T12:00:00.000Z',
        detachedExerciseCount: 2,
        deletedExerciseCount: 2,
      })
    const queryClient = createQueryClient()
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')
    renderEditor({ queryClient })

    fireEvent.click(screen.getByRole('button', { name: 'Delete topic…' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      'Original tests and copies in other topics are independent'
    )
    fireEvent.click(
      within(dialog).getByRole('radio', {
        name: 'Delete the topic exercises too',
      })
    )
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete topic' })
    )

    await waitFor(() => expect(deleteTopic).toHaveBeenCalledOnce())
    expect(deleteTopic).toHaveBeenCalledWith(
      'topic-1',
      4,
      TOPIC_DELETION_CHOICE.DELETE,
      expect.any(String)
    )
    expect(routerPush).toHaveBeenCalledWith(ROUTES.learningTests)
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: learningQueryKeys.ownedTestLibraryPrefix(),
    })
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: learningQueryKeys.copySourcesPrefix(),
    })
  })

  it('should_reuse_the_same_topic_deletion_operation_id_after_an_uncertain_failure', async () => {
    const deleteTopic = vi
      .spyOn(topicAuthoringApi, 'deleteTopic')
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValue({
        topicId: 'topic-1',
        deletedAt: '2026-12-08T12:00:00.000Z',
        detachedExerciseCount: 0,
        deletedExerciseCount: 0,
      })
    renderEditor()

    fireEvent.click(screen.getByRole('button', { name: 'Delete topic…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete topic' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Delete topic' }))

    await waitFor(() => expect(deleteTopic).toHaveBeenCalledTimes(2))
    expect(deleteTopic.mock.calls[1]).toEqual(deleteTopic.mock.calls[0])
    expect(routerPush).toHaveBeenCalledWith(ROUTES.learningTests)
  })

  it('should_allow_a_fresh_choice_and_revision_after_a_definitive_conflict', async () => {
    const deleteTopic = vi
      .spyOn(topicAuthoringApi, 'deleteTopic')
      .mockRejectedValueOnce(
        new LearningApiError('The topic draft changed.', 'CONFLICT', 409)
      )
      .mockResolvedValue({
        topicId: 'topic-1',
        deletedAt: '2026-12-08T12:00:00.000Z',
        detachedExerciseCount: 0,
        deletedExerciseCount: 0,
      })
    const save = vi
      .spyOn(topicAuthoringApi, 'saveDraft')
      .mockResolvedValue({ topicId: 'topic-1', revision: 5 })
    renderEditor()

    fireEvent.click(screen.getByRole('button', { name: 'Delete topic…' }))
    let dialog = await screen.findByRole('alertdialog')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete topic' })
    )
    await screen.findByRole('alert')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'Updated topic' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(save).toHaveBeenCalledOnce())

    fireEvent.click(screen.getByRole('button', { name: 'Delete topic…' }))
    dialog = await screen.findByRole('alertdialog')
    fireEvent.click(
      within(dialog).getByRole('radio', {
        name: 'Delete the topic exercises too',
      })
    )
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete topic' })
    )

    await waitFor(() => expect(deleteTopic).toHaveBeenCalledTimes(2))
    expect(deleteTopic.mock.calls[0]?.slice(0, 3)).toEqual([
      'topic-1',
      4,
      TOPIC_DELETION_CHOICE.KEEP_PRIVATE,
    ])
    expect(deleteTopic.mock.calls[1]?.slice(0, 3)).toEqual([
      'topic-1',
      5,
      TOPIC_DELETION_CHOICE.DELETE,
    ])
    expect(deleteTopic.mock.calls[1]?.[3]).not.toBe(
      deleteTopic.mock.calls[0]?.[3]
    )
    expect(routerPush).toHaveBeenCalledWith(ROUTES.learningTests)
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
    expect(save).toHaveBeenCalledWith(
      'topic-1',
      4,
      {
        ...initialDraft.content,
        title: 'Updated topic',
      },
      []
    )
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

  it('should_disable_save_and_publish_while_a_material_image_is_uploading', async () => {
    vi.spyOn(topicAuthoringApi, 'saveDraft').mockResolvedValue({
      topicId: 'topic-1',
      revision: 5,
    })
    let completeUpload:
      | ((media: {
          id: string
          mimeType: 'image/png'
          byteSize: number
          width: number
          height: number
        }) => void)
      | undefined
    vi.spyOn(learningMediaApi, 'upload').mockImplementation(
      () =>
        new Promise((resolve) => {
          completeUpload = resolve
        })
    )
    renderEditor()

    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'Updated topic' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(screen.getByText('Saved')).toBeInTheDocument())
    expect(
      screen.getByRole('button', { name: 'Publish saved version' })
    ).toBeEnabled()

    fireEvent.change(screen.getByLabelText('Add image file input'), {
      target: {
        files: [new File(['image'], 'chart.png', { type: 'image/png' })],
      },
    })
    expect(await screen.findAllByText('Uploading image…')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Publish saved version' })
    ).toBeDisabled()

    if (!completeUpload) throw new Error('The upload request did not start')
    const finishUpload = completeUpload
    await act(async () => {
      finishUpload({
        id: 'bdf105e9-c77b-45e8-94f9-bd3d50964511',
        mimeType: 'image/png',
        byteSize: 5,
        width: 2,
        height: 3,
      })
    })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled()
    )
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
    expect(screen.getByRole('link', { name: 'Edit exercise' })).toHaveAttribute(
      'href',
      '/learning/tests/copy-1/edit'
    )
    expect(
      screen.getByRole('button', { name: 'Keep private' })
    ).toBeInTheDocument()
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    expect(save).toHaveBeenCalledWith(
      'topic-1',
      5,
      {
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
      },
      ['copy-1']
    )
  })

  it('should_hide_the_topic_draft_after_the_server_revokes_access_and_restore_it_only_after_a_successful_check', async () => {
    const save = vi
      .spyOn(topicAuthoringApi, 'saveDraft')
      .mockRejectedValue(
        new LearningApiError('Learning topic is restricted', 'FORBIDDEN', 403)
      )
    const loadLatest = vi.fn(async () => initialDraft)
    renderEditor({ loadLatest })

    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'Unsaved private material' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Draft access unavailable' })
      ).toBeInTheDocument()
    )
    expect(save).toHaveBeenCalledOnce()
    expect(
      screen.queryByRole('textbox', { name: 'Title' })
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Existing heading')).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Check access and reload' })
    )
    await waitFor(() => expect(loadLatest).toHaveBeenCalledOnce())
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue(
      'Initial topic'
    )
  })

  it('should_keep_the_topic_editor_visible_when_only_a_copy_source_denies_access', async () => {
    vi.spyOn(topicAuthoringApi, 'searchCopySources').mockResolvedValue({
      items: [
        {
          testId: 'restricted-source',
          snapshot: 'PUBLISHED',
          revision: 3,
          title: 'Restricted source',
          description: '',
          englishLevel: null,
          isOwnedByActor: false,
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 20,
    })
    vi.spyOn(topicAuthoringApi, 'copyExercise').mockRejectedValue(
      new LearningApiError('Learning test is restricted', 'FORBIDDEN', 403)
    )
    const loadLatest = vi.fn(async () => initialDraft)
    renderEditor({ loadLatest })

    fireEvent.click(screen.getByRole('button', { name: 'Add exercise' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Copy to topic' })
    )

    await waitFor(() => expect(loadLatest).toHaveBeenCalledOnce())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue(
      'Initial topic'
    )
    expect(
      screen.queryByRole('heading', { name: 'Draft access unavailable' })
    ).not.toBeInTheDocument()
  })

  it('should_keep_a_published_exercise_visible_until_topic_removal_is_published', async () => {
    const draft: LearningTopicDraft = {
      ...initialDraft,
      exercises: [
        {
          testId: 'exercise-1',
          title: 'Future forms test',
          draftPosition: 0,
          publishedPosition: 0,
          status: 'AVAILABLE',
        },
        {
          testId: 'exercise-2',
          title: 'Second test',
          draftPosition: 1,
          publishedPosition: 1,
          status: 'AVAILABLE',
        },
      ],
    }
    const remove = vi
      .spyOn(topicAuthoringApi, 'removeExercise')
      .mockResolvedValue({
        topicId: 'topic-1',
        testId: 'exercise-1',
        revision: 5,
        result: 'REMOVED_FROM_DRAFT',
      })
    const publish = vi
      .spyOn(topicAuthoringApi, 'publish')
      .mockResolvedValue({ topicId: 'topic-1', versionNumber: 2 })
    vi.spyOn(topicAuthoringApi, 'issuePublicationTicket').mockResolvedValue({
      ticket: 'topic-ticket',
      admissionDeadline: 123,
    })
    renderEditor({ draft })

    const removeButtons = screen.getAllByRole('button', {
      name: 'Remove from draft',
    })
    const firstRemoveButton = removeButtons[0]
    if (!firstRemoveButton) throw new Error('Expected a published exercise')
    fireEvent.click(firstRemoveButton)
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(remove).toHaveBeenCalledOnce())
    expect(remove).toHaveBeenCalledWith(
      'topic-1',
      'exercise-1',
      4,
      'KEEP_PRIVATE',
      expect.any(String)
    )
    expect(await screen.findByText('Pending removal')).toBeInTheDocument()
    expect(
      screen.getByText('Draft position 1 · Published position 2')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Publish saved version' })
    ).toBeEnabled()

    fireEvent.click(
      screen.getByRole('button', { name: 'Publish saved version' })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(publish).toHaveBeenCalledOnce())
    expect(screen.queryByText('Pending removal')).not.toBeInTheDocument()
  })

  it('should_save_a_keyboard_reordered_exercise_list_with_the_topic_draft', async () => {
    const draft: LearningTopicDraft = {
      ...initialDraft,
      exercises: [
        {
          testId: 'exercise-1',
          title: 'First exercise',
          draftPosition: 0,
          publishedPosition: 0,
          status: 'AVAILABLE',
        },
        {
          testId: 'exercise-2',
          title: 'Second exercise',
          draftPosition: 1,
          publishedPosition: 1,
          status: 'AVAILABLE',
        },
        {
          testId: 'exercise-3',
          title: 'Pending removal',
          draftPosition: null,
          publishedPosition: 2,
          status: 'AVAILABLE',
        },
      ],
    }
    const save = vi
      .spyOn(topicAuthoringApi, 'saveDraft')
      .mockResolvedValue({ topicId: 'topic-1', revision: 5 })
    renderEditor({ draft })

    fireEvent.click(
      screen.getByRole('button', { name: 'Move Second exercise up' })
    )

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    expect(save).toHaveBeenCalledWith('topic-1', 4, initialDraft.content, [
      'exercise-2',
      'exercise-1',
    ])
  })

  it('should_restore_a_pending_published_exercise_to_the_topic_draft', async () => {
    const draft: LearningTopicDraft = {
      ...initialDraft,
      exercises: [
        {
          testId: 'exercise-1',
          title: 'Current exercise',
          draftPosition: 0,
          publishedPosition: 0,
          status: 'AVAILABLE',
        },
        {
          testId: 'exercise-2',
          title: 'Pending removal',
          draftPosition: null,
          publishedPosition: 1,
          status: 'AVAILABLE',
        },
      ],
    }
    const restore = vi
      .spyOn(topicAuthoringApi, 'restoreExercise')
      .mockResolvedValue({
        topicId: 'topic-1',
        testId: 'exercise-2',
        revision: 5,
      })
    renderEditor({ draft })

    fireEvent.click(screen.getByRole('button', { name: 'Restore to draft' }))

    await waitFor(() => expect(restore).toHaveBeenCalledOnce())
    expect(restore).toHaveBeenCalledWith(
      'topic-1',
      'exercise-2',
      4,
      expect.any(String)
    )
    expect(await screen.findByText(/Draft position 2/)).toBeInTheDocument()
    expect(screen.getAllByText('Pending removal')).toHaveLength(1)
  })

  it('should_offer_to_keep_a_never_published_exercise_as_private', async () => {
    const draft: LearningTopicDraft = {
      ...initialDraft,
      exercises: [
        {
          testId: 'exercise-1',
          title: 'Incomplete draft test',
          draftPosition: 0,
          publishedPosition: null,
          status: 'AVAILABLE',
        },
      ],
    }
    const remove = vi
      .spyOn(topicAuthoringApi, 'removeExercise')
      .mockResolvedValue({
        topicId: 'topic-1',
        testId: 'exercise-1',
        revision: 5,
        result: 'KEPT_PRIVATE',
      })
    const queryClient = createQueryClient()
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')
    renderEditor({ draft, queryClient })

    fireEvent.click(screen.getByRole('button', { name: 'Keep private' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(remove).toHaveBeenCalledOnce())
    expect(remove).toHaveBeenCalledWith(
      'topic-1',
      'exercise-1',
      4,
      'KEEP_PRIVATE',
      expect.any(String)
    )
    expect(screen.queryByText('Incomplete draft test')).not.toBeInTheDocument()
    expect(
      await screen.findByText('No exercises have been added to this topic yet.')
    ).toBeInTheDocument()
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: learningQueryKeys.ownedTestLibraryPrefix(),
    })
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: learningQueryKeys.copySourcesPrefix(),
    })
  })

  it('should_keep_topic_access_and_allow_metadata_only_removal_when_an_exercise_is_restricted', async () => {
    const draft: LearningTopicDraft = {
      ...initialDraft,
      exercises: [
        {
          testId: 'restricted-test',
          title: null,
          draftPosition: 0,
          publishedPosition: 0,
          status: 'RESTRICTED',
        },
      ],
    }
    const publish = vi
      .spyOn(topicAuthoringApi, 'publish')
      .mockRejectedValue(
        new LearningApiError('Learning test is restricted', 'FORBIDDEN', 403)
      )
    vi.spyOn(topicAuthoringApi, 'issuePublicationTicket').mockResolvedValue({
      ticket: 'topic-ticket',
      admissionDeadline: 123,
    })
    const remove = vi
      .spyOn(topicAuthoringApi, 'removeExercise')
      .mockResolvedValue({
        topicId: 'topic-1',
        testId: 'restricted-test',
        revision: 5,
        result: 'REMOVED_FROM_DRAFT',
      })
    const loadLatest = vi.fn(async () => draft)
    renderEditor({ draft, loadLatest })

    fireEvent.click(
      screen.getByRole('button', { name: 'Publish saved version' })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(publish).toHaveBeenCalledOnce())
    await waitFor(() => expect(loadLatest).toHaveBeenCalledOnce())
    expect(
      screen.queryByRole('heading', { name: 'Draft access unavailable' })
    ).not.toBeInTheDocument()
    expect(screen.getByText('Restricted')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Remove from draft' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(remove).toHaveBeenCalledOnce())
    expect(remove).toHaveBeenCalledWith(
      'topic-1',
      'restricted-test',
      4,
      'KEEP_PRIVATE',
      expect.any(String)
    )
    expect(
      await screen.findByText('Pending removal · Restricted')
    ).toBeInTheDocument()
  })

  it('should_lock_edits_while_rechecking_topic_access_after_a_restricted_exercise_publish_denial', async () => {
    const draft: LearningTopicDraft = {
      ...initialDraft,
      exercises: [
        {
          testId: 'restricted-test',
          title: null,
          draftPosition: 0,
          publishedPosition: 0,
          status: 'RESTRICTED',
        },
      ],
    }
    vi.spyOn(topicAuthoringApi, 'publish').mockRejectedValue(
      new LearningApiError('Learning test is restricted', 'FORBIDDEN', 403)
    )
    vi.spyOn(topicAuthoringApi, 'issuePublicationTicket').mockResolvedValue({
      ticket: 'topic-ticket',
      admissionDeadline: 123,
    })
    let resolveLatest: ((latest: LearningTopicDraft) => void) | undefined
    const loadLatest = vi.fn(
      () =>
        new Promise<LearningTopicDraft>((resolve) => {
          resolveLatest = resolve
        })
    )
    renderEditor({ draft, loadLatest })

    fireEvent.click(
      screen.getByRole('button', { name: 'Publish saved version' })
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
    const title = await screen.findByRole('textbox', { name: 'Title' })
    await waitFor(() => expect(loadLatest).toHaveBeenCalledOnce())
    expect(title).toBeDisabled()
    expect(screen.getByText('Loading latest draft…')).toBeInTheDocument()

    await act(async () => resolveLatest?.(draft))
    expect(title).toHaveValue('Initial topic')
    expect(title).toBeEnabled()
    expect(screen.queryByText('Loading latest draft…')).not.toBeInTheDocument()
  })

  it('should_offer_metadata_only_deletion_for_a_never_published_restricted_exercise', async () => {
    const draft: LearningTopicDraft = {
      ...initialDraft,
      exercises: [
        {
          testId: 'restricted-test',
          title: null,
          draftPosition: 0,
          publishedPosition: null,
          status: 'RESTRICTED',
        },
      ],
    }
    const remove = vi
      .spyOn(topicAuthoringApi, 'removeExercise')
      .mockResolvedValue({
        topicId: 'topic-1',
        testId: 'restricted-test',
        revision: 5,
        result: 'DELETED',
      })
    renderEditor({ draft })

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete restricted test' })
    )
    expect(
      await screen.findByText(/without opening its content/u)
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(remove).toHaveBeenCalledOnce())
    expect(remove).toHaveBeenCalledWith(
      'topic-1',
      'restricted-test',
      4,
      'DELETE',
      expect.any(String)
    )
  })

  it('should_preserve_local_topic_edits_when_an_exercise_was_removed_in_another_tab', async () => {
    const draft: LearningTopicDraft = {
      ...initialDraft,
      exercises: [
        {
          testId: 'exercise-1',
          title: 'Incomplete test',
          draftPosition: 0,
          publishedPosition: null,
          status: 'AVAILABLE',
        },
      ],
    }
    const latest: LearningTopicDraft = {
      ...initialDraft,
      revision: 5,
      exercises: [],
    }
    const remove = vi
      .spyOn(topicAuthoringApi, 'removeExercise')
      .mockRejectedValue(new LearningApiError('Not found', 'NOT_FOUND', 404))
    const loadLatest = vi.fn(async () => latest)
    renderEditor({ draft, loadLatest })

    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), {
      target: { value: 'Unsaved topic title' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Keep private' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))

    await waitFor(() => expect(remove).toHaveBeenCalledOnce())
    expect(
      await screen.findByText(/exercise list changed elsewhere/u)
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue(
      'Unsaved topic title'
    )
    expect(screen.getByText('This draft changed elsewhere')).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Draft access unavailable' })
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Incomplete test')).not.toBeInTheDocument()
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
