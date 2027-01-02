'use client'

import { type FormEvent, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError } from '@/shared/api'
import { ROUTES } from '@/shared/config'
import { type LanguageProfile } from '@/entities/language-profile'
import { partnerKeys } from '@/entities/partner'
import { type User } from '@/entities/user'
import { saveLanguageProfile } from '../api/save-language-profile'
import { toAvatarKey } from './avatar-key'
import { toFormErrors } from './language-profile-errors'
import {
  type LanguageProfileFormInput,
  type LanguageProfileFormValues,
  LanguageProfileSchema,
} from './language-profile.schema'

export type LanguageProfileAccount = Pick<
  User,
  'firstName' | 'lastName' | 'avatar'
>

type UseLanguageProfileFormOptions = {
  account: LanguageProfileAccount
  profile: LanguageProfile | null
}

function getDefaultValues({
  account,
  profile,
}: UseLanguageProfileFormOptions): Partial<LanguageProfileFormInput> {
  return {
    displayName: profile?.displayName ?? account.firstName,
    nativeLanguages: profile?.nativeLanguages ?? [],
    learningLanguage: profile?.learningLanguage,
    learningLevel: profile?.learningLevel,
    interests: profile?.interests ?? [],
    about: profile?.about ?? '',
    isDiscoverable: profile?.isDiscoverable ?? true,
    showsPresence: profile?.showsPresence ?? true,
  }
}

function showSavedMessage({ isDiscoverable }: LanguageProfile): void {
  toast.success('Profile saved', {
    description: isDiscoverable
      ? 'You are visible in partner search.'
      : 'You are hidden from partner search.',
  })
}

export function useLanguageProfileForm(options: UseLanguageProfileFormOptions) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [hasFailed, setHasFailed] = useState(false)
  const [isLeaving, startLeaving] = useTransition()
  const avatarKey = toAvatarKey(options.account.avatar)

  const form = useForm<
    LanguageProfileFormInput,
    unknown,
    LanguageProfileFormValues
  >({
    resolver: zodResolver(LanguageProfileSchema),
    defaultValues: getDefaultValues(options),
  })

  const isSaving = form.formState.isSubmitting || isLeaving

  const showError = (error: unknown) => {
    const isApiError = error instanceof ApiError
    // The client of social-chat already opens the sign-in page.
    if (isApiError && error.isUnauthorized) return

    const { formErrors, hasOtherErrors } = toFormErrors(
      isApiError ? error.fieldErrors : []
    )
    formErrors.forEach(({ field, message }, index) =>
      form.setError(field, { message }, { shouldFocus: index === 0 })
    )
    setHasFailed(hasOtherErrors || formErrors.length === 0)
  }

  const save = async ({ about, ...values }: LanguageProfileFormValues) => {
    try {
      const saved = await saveLanguageProfile({
        ...values,
        about: about || null,
        avatarKey,
      })

      showSavedMessage(saved)
      // The order, the matches and the first language of the search come from this profile.
      queryClient.removeQueries({ queryKey: partnerKeys.all })
      startLeaving(() => {
        router.push(ROUTES.partners)
        // Without this, going back would show the form with the values before saving.
        router.refresh()
      })
    } catch (error) {
      showError(error)
    }
  }

  const submit = form.handleSubmit(save)

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSaving) return

    setHasFailed(false)
    void submit(event)
  }

  return { form, avatarKey, hasFailed, isSaving, onSubmit }
}
