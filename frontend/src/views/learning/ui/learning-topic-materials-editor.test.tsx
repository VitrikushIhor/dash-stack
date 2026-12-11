import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { learningMediaApi } from '../api/learning-media-api'
import type { LearningMaterialDocument } from '../model/learning-topic-content.schema'
import { LearningMaterialBlockEditor } from './learning-material-block-editor'
import { LearningTopicMaterialsEditor } from './learning-topic-materials-editor'

vi.mock('../api/learning-media-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/learning-media-api')>()),
  learningMediaApi: { upload: vi.fn() },
}))

const materials: LearningMaterialDocument = {
  schemaVersion: 1,
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'First block' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Second block' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Third block' }] },
  ],
}

describe('LearningTopicMaterialsEditor', () => {
  afterEach(() => vi.resetAllMocks())

  it('should_move_focus_to_an_enabled_control_when_a_block_reaches_the_first_position', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    await user.click(
      screen.getByRole('button', { name: 'Move material block 2 up' })
    )
    const reordered = onChange.mock.calls[0]?.[0]
    expect(reordered).toBeDefined()
    if (!reordered) throw new Error('The reorder callback was not called')
    rerender(
      <LearningTopicMaterialsEditor materials={reordered} onChange={onChange} />
    )

    const focusedButton = screen.getByRole('button', {
      name: 'Move material block 1 down',
    })
    expect(document.activeElement).toBe(focusedButton)
    expect(focusedButton).toBeEnabled()
  })

  it('should_move_focus_to_an_enabled_control_when_a_block_reaches_the_last_position', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    await user.click(
      screen.getByRole('button', { name: 'Move material block 2 down' })
    )
    const reordered = onChange.mock.calls[0]?.[0]
    expect(reordered).toBeDefined()
    if (!reordered) throw new Error('The reorder callback was not called')
    rerender(
      <LearningTopicMaterialsEditor materials={reordered} onChange={onChange} />
    )

    const focusedButton = screen.getByRole('button', {
      name: 'Move material block 3 up',
    })
    expect(document.activeElement).toBe(focusedButton)
    expect(focusedButton).toBeEnabled()
  })

  it('should_keep_the_moved_block_and_its_focused_controls_together', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    const moveButton = screen.getByRole('button', {
      name: 'Move material block 1 down',
    })
    await user.click(moveButton)

    const reordered = onChange.mock.calls[0]?.[0]
    expect(reordered).toBeDefined()
    if (!reordered) throw new Error('The reorder callback was not called')
    expect(reordered.content).toEqual([
      materials.content[1],
      materials.content[0],
      materials.content[2],
    ])
    rerender(
      <LearningTopicMaterialsEditor materials={reordered} onChange={onChange} />
    )

    expect(document.activeElement).toBe(moveButton)
    expect(moveButton).toHaveAccessibleName('Move material block 2 down')
    expect(
      screen.getAllByRole('textbox', { name: 'Text segment 1' })[0]
    ).toHaveValue('Second block')
    expect(
      screen.getAllByRole('textbox', { name: 'Text segment 1' })[1]
    ).toHaveValue('First block')
  })

  it('should_focus_an_adjacent_block_when_removing_a_material_block', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    await user.click(
      screen.getByRole('button', { name: 'Remove material block 2' })
    )
    const updated = onChange.mock.calls[0]?.[0]
    expect(updated).toBeDefined()
    if (!updated) throw new Error('The remove callback was not called')
    rerender(
      <LearningTopicMaterialsEditor materials={updated} onChange={onChange} />
    )

    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Remove material block 2' })
    )
  })

  it('should_focus_add_heading_when_removing_the_last_material_block', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const firstBlock = materials.content[0]
    if (!firstBlock) throw new Error('The material fixture is empty')
    const onlyBlock: LearningMaterialDocument = {
      ...materials,
      content: [firstBlock],
    }
    const { rerender } = render(
      <LearningTopicMaterialsEditor materials={onlyBlock} onChange={onChange} />
    )

    await user.click(
      screen.getByRole('button', { name: 'Remove material block 1' })
    )
    const updated = onChange.mock.calls[0]?.[0]
    expect(updated).toBeDefined()
    if (!updated) throw new Error('The remove callback was not called')
    rerender(
      <LearningTopicMaterialsEditor materials={updated} onChange={onChange} />
    )

    const addHeading = screen.getByRole('button', { name: 'Add heading' })
    expect(document.activeElement).toBe(addHeading)
  })

  it('should_add_an_image_block_after_a_successful_upload', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    vi.mocked(learningMediaApi.upload).mockResolvedValue({
      id: 'bdf105e9-c77b-45e8-94f9-bd3d50964511',
      mimeType: 'image/png',
      byteSize: 5,
      width: 2,
      height: 3,
    })
    render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    await user.upload(
      screen.getByLabelText('Add image file input'),
      new File(['image'], 'chart.png', { type: 'image/png' })
    )

    await waitFor(() => expect(onChange).toHaveBeenCalledOnce())
    expect(onChange.mock.calls[0]?.[0].content.at(-1)).toEqual({
      type: 'figure',
      assetId: 'bdf105e9-c77b-45e8-94f9-bd3d50964511',
      caption: '',
    })
  })

  it('should_leave_the_materials_unchanged_when_image_upload_fails', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    vi.mocked(learningMediaApi.upload).mockRejectedValue(
      new Error('The image could not be uploaded.')
    )
    render(
      <LearningTopicMaterialsEditor materials={materials} onChange={onChange} />
    )

    await user.upload(
      screen.getByLabelText('Add image file input'),
      new File(['image'], 'chart.png', { type: 'image/png' })
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The image could not be uploaded.'
    )
    expect(onChange).not.toHaveBeenCalled()
  })

  it('should_preview_and_replace_an_existing_image', async () => {
    const user = userEvent.setup()
    const block = {
      type: 'figure',
      assetId: 'bdf105e9-c77b-45e8-94f9-bd3d50964511',
      caption: 'Existing chart',
    } as const
    const onChange = vi.fn<(next: typeof block) => void>()
    vi.mocked(learningMediaApi.upload).mockResolvedValue({
      id: 'd0f2c9eb-d4d6-43a7-8c62-a9fb66354222',
      mimeType: 'image/webp',
      byteSize: 5,
      width: 2,
      height: 3,
    })
    render(<LearningMaterialBlockEditor block={block} onChange={onChange} />)

    expect(screen.getByRole('img', { name: 'Existing chart' })).toHaveAttribute(
      'src',
      '/api/proxy/learning/media/bdf105e9-c77b-45e8-94f9-bd3d50964511'
    )
    await user.upload(
      screen.getByLabelText('Replace image file input'),
      new File(['image'], 'replacement.webp', { type: 'image/webp' })
    )

    await waitFor(() => expect(onChange).toHaveBeenCalledOnce())
    expect(onChange.mock.calls[0]?.[0]).toEqual({
      ...block,
      assetId: 'd0f2c9eb-d4d6-43a7-8c62-a9fb66354222',
    })
  })

  it('should_disable_material_edits_until_an_image_upload_finishes', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    const onUploadStateChange = vi.fn<(isUploading: boolean) => void>()
    let completeUpload:
      | ((media: {
          id: string
          mimeType: 'image/png'
          byteSize: number
          width: number
          height: number
        }) => void)
      | undefined
    vi.mocked(learningMediaApi.upload).mockImplementation(
      () =>
        new Promise((resolve) => {
          completeUpload = resolve
        })
    )
    render(
      <LearningTopicMaterialsEditor
        materials={materials}
        onChange={onChange}
        onUploadStateChange={onUploadStateChange}
      />
    )

    await user.upload(
      screen.getByLabelText('Add image file input'),
      new File(['image'], 'chart.png', { type: 'image/png' })
    )

    expect(
      await screen.findByRole('button', { name: 'Uploading image…' })
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Add paragraph' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Remove material block 1' })
    ).toBeDisabled()
    expect(onUploadStateChange).toHaveBeenLastCalledWith(true)

    if (!completeUpload) throw new Error('The upload request did not start')
    completeUpload({
      id: 'bdf105e9-c77b-45e8-94f9-bd3d50964511',
      mimeType: 'image/png',
      byteSize: 5,
      width: 2,
      height: 3,
    })
    await waitFor(() => expect(onChange).toHaveBeenCalledOnce())
    expect(onUploadStateChange).toHaveBeenLastCalledWith(false)
  })

  it('should_disable_add_image_at_the_fifty_image_limit', () => {
    const fiftyImages: LearningMaterialDocument = {
      ...materials,
      content: Array.from({ length: 50 }, (_, index) => ({
        type: 'figure' as const,
        assetId: `asset-${index}`,
        caption: '',
      })),
    }
    const onChange = vi.fn<(next: LearningMaterialDocument) => void>()
    render(
      <LearningTopicMaterialsEditor
        materials={fiftyImages}
        onChange={onChange}
      />
    )

    expect(screen.getByText('50 of 50 images used.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Add image' })).toBeDisabled()
  })
})
