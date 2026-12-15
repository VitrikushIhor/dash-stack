import { type Metadata } from 'next'
import { describe, expect, it, vi } from 'vitest'
import { metadata as layoutMetadata } from './layout'
import { metadata as resultMetadata } from './results/[attemptId]/page'
import { metadata as testEditMetadata } from './tests/[testId]/edit/page'
import { metadata as testMetadata } from './tests/[testId]/page'
import { metadata as myTestsMetadata } from './tests/mine/page'
import { metadata as newTestMetadata } from './tests/new/page'
import { metadata as testsMetadata } from './tests/page'
import { metadata as topicEditMetadata } from './topics/[topicId]/edit/page'
import { metadata as exerciseMetadata } from './topics/[topicId]/exercises/[testId]/page'
import { metadata as topicMetadata } from './topics/[topicId]/page'
import { metadata as myTopicsMetadata } from './topics/mine/page'
import { metadata as newTopicMetadata } from './topics/new/page'
import { metadata as topicsMetadata } from './topics/page'

vi.mock('server-only', () => ({}))
vi.mock('@/entities/user/server', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/widgets/site-header', () => ({ LearningHeader: () => null }))
vi.mock('@/views/learning', () => ({}))
vi.mock('@/views/learning/loading', () => ({}))

const privatePages: [string, Metadata][] = [
  ['/learning/tests/mine', myTestsMetadata],
  ['/learning/tests/new', newTestMetadata],
  ['/learning/tests/[testId]/edit', testEditMetadata],
  ['/learning/topics/mine', myTopicsMetadata],
  ['/learning/topics/new', newTopicMetadata],
  ['/learning/topics/[topicId]/edit', topicEditMetadata],
  ['/learning/results/[attemptId]', resultMetadata],
]

const publicPages: [string, Metadata][] = [
  ['/learning/tests', testsMetadata],
  ['/learning/topics', topicsMetadata],
  ['/learning/tests/[testId]', testMetadata],
  ['/learning/topics/[topicId]', topicMetadata],
  ['/learning/topics/[topicId]/exercises/[testId]', exerciseMetadata],
]

describe('learning metadata', () => {
  it('should_define_a_title_template_and_indexable_defaults_in_the_layout', () => {
    expect(layoutMetadata.title).toEqual({
      default: 'Learning | Dash Stack',
      template: '%s | Dash Stack',
    })
    expect(layoutMetadata.description).toBeTruthy()
    expect(layoutMetadata.robots).toEqual({ index: true, follow: true })
    expect(layoutMetadata.openGraph).toMatchObject({
      type: 'website',
      siteName: 'Dash Stack',
    })
    expect(layoutMetadata.twitter).toMatchObject({ card: 'summary' })
  })

  it.each(privatePages)('should_not_index_%s', (_route, metadata) => {
    expect(metadata.robots).toEqual({ index: false, follow: false })
  })

  it.each(publicPages)('should_leave_%s_indexable', (_route, metadata) => {
    expect(metadata.robots).toBeUndefined()
  })

  it.each([
    ['/learning/tests', testsMetadata],
    ['/learning/topics', topicsMetadata],
  ])('should_describe_the_%s_catalog', (_route, metadata) => {
    expect(metadata.description).toBeTruthy()
  })
})
