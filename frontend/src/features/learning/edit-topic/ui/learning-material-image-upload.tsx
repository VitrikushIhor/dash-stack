'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import {
  LEARNING_MEDIA_MIME_TYPES,
  type UploadedLearningMedia,
  learningMediaApi,
} from '@/entities/learning'

const ACCEPTED_IMAGE_TYPES = LEARNING_MEDIA_MIME_TYPES.join(',')

export function LearningMaterialImageUpload({
  label,
  onUploaded,
  disabled = false,
  onUploadStateChange,
}: {
  label: string
  onUploaded: (media: UploadedLearningMedia) => void
  disabled?: boolean
  onUploadStateChange?: (uploadId: string, isUploading: boolean) => void
}) {
  const uploadId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const isMounted = useRef(true)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  const upload = async (file: File) => {
    setError(null)
    setIsUploading(true)
    onUploadStateChange?.(uploadId, true)
    try {
      const media = await learningMediaApi.upload(file)
      if (isMounted.current) onUploaded(media)
    } catch (failure: unknown) {
      if (isMounted.current)
        setError(
          failure instanceof Error
            ? failure.message
            : 'The image could not be uploaded.'
        )
    } finally {
      if (isMounted.current) {
        setIsUploading(false)
        onUploadStateChange?.(uploadId, false)
      }
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className='space-y-2'>
      <input
        ref={inputRef}
        type='file'
        accept={ACCEPTED_IMAGE_TYPES}
        disabled={disabled || isUploading}
        aria-label={`${label} file input`}
        className='sr-only'
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          return file ? upload(file) : undefined
        }}
      />
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={disabled || isUploading}
        aria-busy={isUploading}
        onClick={() => inputRef.current?.click()}
      >
        <ImageIcon className='size-4' aria-hidden='true' />
        {isUploading ? 'Uploading image…' : label}
      </Button>
      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {error}
        </p>
      )}
    </div>
  )
}
