'use client'

import { type FormEvent, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  IntroductionSchema,
  type IntroductionValues,
  getIntroErrorMessage,
} from './introduction.schema'

type UseIntroductionFormOptions = {
  draft: string
  isBusy: boolean
  /** Answers why the service does not accept the text */
  onSend: (intro: string) => Promise<string | undefined>
  /** Keeps the text when the form leaves the page before the request is sent */
  onLeave: (intro: string) => void
}

export function useIntroductionForm({
  draft,
  isBusy,
  onSend,
  onLeave,
}: UseIntroductionFormOptions) {
  const form = useForm<IntroductionValues>({
    resolver: zodResolver(IntroductionSchema),
    defaultValues: { intro: draft },
  })
  const { getValues, setError } = form

  useEffect(() => () => onLeave(getValues('intro')), [getValues, onLeave])

  const submit = form.handleSubmit(async ({ intro }) => {
    const reason = await onSend(intro)
    if (reason) setError('intro', { message: getIntroErrorMessage(reason) })
  })

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isBusy) void submit(event)
  }

  return { form, onSubmit }
}
