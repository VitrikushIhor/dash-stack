import type { ReactNode } from 'react'
import { type GapPromptParagraph } from '@/entities/learning'
import { type GapPromptBlock } from './player-content-types'

export function GapPromptBlockView({
  block,
  blockKey,
  renderParagraph,
}: {
  block: GapPromptBlock
  blockKey: string
  renderParagraph: (paragraph: GapPromptParagraph, key: string) => ReactNode
}) {
  if (block.type === 'paragraph') return renderParagraph(block, blockKey)
  const isBulleted = block.type === 'bulletList'
  const List = isBulleted ? 'ul' : 'ol'
  return (
    <List
      className={`list-inside pl-6 ${isBulleted ? 'list-disc' : 'list-decimal'}`}
    >
      {block.content.map((item, itemIndex) => (
        <li key={`${blockKey}-${itemIndex}`}>
          {item.content.map((paragraph, paragraphIndex) =>
            renderParagraph(
              paragraph,
              `${blockKey}-${itemIndex}-${paragraphIndex}`
            )
          )}
        </li>
      ))}
    </List>
  )
}
