'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { learningTopicPlayerApi } from '../api/topic-player-api'

const IMAGE_STATUS = {
  LOADING: 'loading',
  LOADED: 'loaded',
  ERROR: 'error',
} as const

const IMAGE_BOX = { WIDTH: 1200, HEIGHT: 800 } as const
const DEFAULT_ALT = 'Topic image'

type ImageState =
  | { key: string; status: typeof IMAGE_STATUS.LOADING }
  | { key: string; status: typeof IMAGE_STATUS.LOADED; url: string }
  | { key: string; status: typeof IMAGE_STATUS.ERROR }

const placeholderClassName =
  'bg-muted text-muted-foreground flex min-h-32 items-center justify-center rounded-md text-sm'

function useTopicImage(
  topicId: string,
  assetId: string,
  ticket: string | null
) {
  const key = `${topicId}:${assetId}:${ticket}`
  const [image, setImage] = useState<ImageState>({
    key,
    status: IMAGE_STATUS.LOADING,
  })

  useEffect(() => {
    if (ticket === null) return
    const controller = new AbortController()
    let active = true
    let objectUrl: string | null = null

    void learningTopicPlayerApi
      .readTopicMedia(topicId, assetId, ticket, controller.signal)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setImage({ key, status: IMAGE_STATUS.LOADED, url: objectUrl })
      })
      .catch(() => {
        if (active) setImage({ key, status: IMAGE_STATUS.ERROR })
      })

    return () => {
      active = false
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [assetId, key, ticket, topicId])

  const markFailed = () => setImage({ key, status: IMAGE_STATUS.ERROR })
  if (ticket === null)
    return { image: { key, status: IMAGE_STATUS.ERROR }, markFailed }
  const current: ImageState =
    image.key === key ? image : { key, status: IMAGE_STATUS.LOADING }
  return { image: current, markFailed }
}

function UnavailableTopicImage({ alt }: { alt: string }) {
  return (
    <div role='img' aria-label={alt} className={placeholderClassName}>
      Image preview is unavailable.
    </div>
  )
}

function LoadingTopicImage() {
  return (
    <div aria-busy className={placeholderClassName}>
      <span role='status'>Loading topic image…</span>
    </div>
  )
}

export function LearningTopicFigure({
  topicId,
  assetId,
  ticket,
  caption,
}: {
  topicId: string
  assetId: string
  ticket: string | null
  caption: string
}) {
  const { image, markFailed } = useTopicImage(topicId, assetId, ticket)
  const alt = caption || DEFAULT_ALT

  return (
    <figure className='space-y-2'>
      {image.status === IMAGE_STATUS.LOADED && (
        <Image
          src={image.url}
          alt={alt}
          width={IMAGE_BOX.WIDTH}
          height={IMAGE_BOX.HEIGHT}
          unoptimized
          loading='lazy'
          decoding='async'
          className='mx-auto h-auto max-h-[32rem] max-w-full rounded-md object-contain'
          onError={markFailed}
        />
      )}
      {image.status === IMAGE_STATUS.LOADING && <LoadingTopicImage />}
      {image.status === IMAGE_STATUS.ERROR && (
        <UnavailableTopicImage alt={alt} />
      )}
      {caption && (
        <figcaption className='text-muted-foreground text-sm'>
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
