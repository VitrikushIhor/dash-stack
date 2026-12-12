import {
  type LearningTopicPlayerMaterialBlock as LearningMaterialBlock,
  type LearningTopicPlayerMaterialInlineNode as LearningMaterialInlineNode,
  type LearningMaterialList,
} from '@/entities/learning'
import { LearningTopicFigure } from './learning-topic-figure'

const headingTags: Readonly<Record<number, 'h2' | 'h3' | 'h4'>> = {
  1: 'h2',
  2: 'h3',
  3: 'h4',
}

function renderInlineNode(node: LearningMaterialInlineNode, key: string) {
  if (node.type === 'hardBreak') return <br key={key} />

  let content: React.ReactNode = node.text
  for (const mark of node.marks ?? []) {
    if (mark.type === 'bold') content = <strong>{content}</strong>
    if (mark.type === 'italic') content = <em>{content}</em>
    if (mark.type === 'underline') content = <u>{content}</u>
    if (mark.type === 'link') {
      content = (
        <a
          href={mark.href}
          target='_blank'
          rel='noopener noreferrer'
          className='text-primary underline underline-offset-4'
        >
          {content}
        </a>
      )
    }
  }
  return <span key={key}>{content}</span>
}

function renderParagraph(
  block: Extract<LearningMaterialBlock, { type: 'paragraph' }>,
  key: string
) {
  return (
    <p key={key} className='leading-7'>
      {block.content.map((node, index) =>
        renderInlineNode(node, `${key}-${index}`)
      )}
    </p>
  )
}

type TopicMediaContext = { topicId: string; ticket: string | null }

function renderList(
  list: LearningMaterialList,
  key: string,
  media: TopicMediaContext
): React.ReactNode {
  const Tag = list.type === 'bulletList' ? 'ul' : 'ol'
  return (
    <Tag
      key={key}
      className={
        list.type === 'bulletList'
          ? 'list-disc space-y-2 pl-6'
          : 'list-decimal space-y-2 pl-6'
      }
    >
      {list.content.map((item, itemIndex) => (
        <li key={`${key}-${itemIndex}`}>
          {item.content.map((child, childIndex) =>
            child.type === 'paragraph'
              ? renderParagraph(child, `${key}-${itemIndex}-${childIndex}`)
              : renderList(child, `${key}-${itemIndex}-${childIndex}`, media)
          )}
        </li>
      ))}
    </Tag>
  )
}

function renderMaterialBlock(
  block: LearningMaterialBlock,
  index: number,
  media: TopicMediaContext
) {
  const key = `${block.type}-${index}`
  switch (block.type) {
    case 'paragraph':
      return renderParagraph(block, key)
    case 'heading': {
      const Tag = headingTags[block.level]
      return (
        <Tag key={key} className='text-xl font-semibold'>
          {block.content.map((node, nodeIndex) =>
            renderInlineNode(node, `${key}-${nodeIndex}`)
          )}
        </Tag>
      )
    }
    case 'bulletList':
    case 'orderedList':
      return renderList(block, key, media)
    case 'blockquote':
      return (
        <blockquote key={key} className='border-l-2 pl-4 italic'>
          {block.content.map((paragraph, paragraphIndex) =>
            renderParagraph(paragraph, `${key}-${paragraphIndex}`)
          )}
        </blockquote>
      )
    case 'figure':
      return (
        <LearningTopicFigure
          key={key}
          topicId={media.topicId}
          assetId={block.assetId}
          ticket={media.ticket}
          caption={block.caption}
        />
      )
  }
}

export function LearningTopicMaterials({
  content,
  topicId,
  ticket,
}: {
  content: readonly LearningMaterialBlock[]
  topicId: string
  ticket: string | null
}) {
  if (content.length === 0)
    return (
      <p className='text-muted-foreground py-8 text-center'>
        There are no materials for this topic yet.
      </p>
    )

  return (
    <article className='space-y-5'>
      {content.map((block, index) =>
        renderMaterialBlock(block, index, { topicId, ticket })
      )}
    </article>
  )
}
