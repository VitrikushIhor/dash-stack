'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { learningTopicPlayerApi } from '../api/topic-player-api'

type ImageState =
  | { key: string; status: 'loading' }
  | { key: string; status: 'loaded'; url: string }
  | { key: string; status: 'error' }

export function LearningTopicFigure({
  topicId,
  assetId,
  ticket,
  caption,
}: {
  topicId: string
  assetId: string
  ticket: string
  caption: string
}) {
  const key = `${topicId}:${assetId}:${ticket}`
  const [image, setImage] = useState<ImageState>({ key, status: 'loading' })
  const currentImage =
    image.key === key ? image : { key, status: 'loading' as const }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let objectUrl: string | null = null

    void learningTopicPlayerApi
      .readTopicMedia(topicId, assetId, ticket, controller.signal)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setImage({ key, status: 'loaded', url: objectUrl })
      })
      .catch(() => {
        if (active) setImage({ key, status: 'error' })
      })

    return () => {
      active = false
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [assetId, key, ticket, topicId])

  return (
    <figure className='space-y-2'>
      {currentImage.status === 'loaded' ? (
        <Image
          src={currentImage.url}
          alt={caption || 'Topic image'}
          width={1200}
          height={800}
          unoptimized
          loading='lazy'
          decoding='async'
          className='mx-auto h-auto max-h-[32rem] max-w-full rounded-md object-contain'
          onError={() => setImage({ key, status: 'error' })}
        />
      ) : (
        <div
          role={currentImage.status === 'error' ? 'img' : undefined}
          aria-label={
            currentImage.status === 'error'
              ? caption || 'Topic image'
              : undefined
          }
          aria-busy={currentImage.status === 'loading'}
          className='bg-muted text-muted-foreground flex min-h-32 items-center justify-center rounded-md text-sm'
        >
          {currentImage.status === 'loading' ? (
            <span role='status'>Loading topic image…</span>
          ) : (
            'Image preview is unavailable.'
          )}
        </div>
      )}
      {caption && (
        <figcaption className='text-muted-foreground text-sm'>
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
