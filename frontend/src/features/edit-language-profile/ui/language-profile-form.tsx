'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { Loader2Icon } from 'lucide-react'
import { getFileUrl } from '@/shared/api'
import { ROUTES } from '@/shared/config'
import { cn, getUserInitials } from '@/shared/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/core/avatar'
import { Button } from '@/shared/ui/core/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/shared/ui/core/form'
import { Input } from '@/shared/ui/core/input'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LanguageOption,
  type LanguageProfile,
} from '@/entities/language-profile'
import {
  LANGUAGE_PROFILE_LIMITS,
  countCharacters,
} from '../model/language-profile-limits'
import {
  type LanguageProfileAccount,
  useLanguageProfileForm,
} from '../model/use-language-profile-form'
import { InterestPicker } from './interest-picker'
import { LanguageFields } from './language-fields'
import { SaveFailedAlert } from './save-failed-alert'
import { SettingField } from './setting-field'

const { about: MAX_ABOUT, interests: MAX_INTERESTS } = LANGUAGE_PROFILE_LIMITS

type LanguageProfileFormProps = {
  account: LanguageProfileAccount
  profile: LanguageProfile | null
  languages: readonly LanguageOption[]
}

export function LanguageProfileForm({
  account,
  profile,
  languages,
}: LanguageProfileFormProps) {
  const { form, avatarKey, hasFailed, isSaving, onSubmit } =
    useLanguageProfileForm({ account, profile })
  const saveButtonRef = useRef<HTMLButtonElement>(null)

  const retry = () => {
    // The alert closes while saving, so focus moves to a button that stays.
    saveButtonRef.current?.focus()
    saveButtonRef.current?.form?.requestSubmit()
  }

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={onSubmit}
        className='bg-card flex flex-col gap-6 rounded-xl border p-4 shadow-xs sm:p-6'
      >
        <div className='flex items-start gap-4'>
          <Avatar aria-hidden='true' className='size-16'>
            <AvatarImage src={getFileUrl(avatarKey)} alt='' />
            <AvatarFallback className='bg-primary text-primary-foreground text-xl font-semibold'>
              {getUserInitials(account.firstName, account.lastName)}
            </AvatarFallback>
          </Avatar>
          <FormField
            control={form.control}
            name='displayName'
            render={({ field }) => (
              <FormItem className='min-w-0 flex-1'>
                <FormLabel>Name</FormLabel>
                <FormControl>
                  <Input autoComplete='name' readOnly={isSaving} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <LanguageFields
          control={form.control}
          languages={languages}
          isReadOnly={isSaving}
        />

        <FormField
          control={form.control}
          name='interests'
          render={({ field }) => {
            const isFull = field.value.length >= MAX_INTERESTS

            return (
              <FormItem>
                <FormControl>
                  <InterestPicker
                    {...field}
                    label={`Interests, up to ${MAX_INTERESTS}`}
                    isFull={isFull}
                    isReadOnly={isSaving}
                  />
                </FormControl>
                <FormDescription aria-live='polite' className='empty:sr-only'>
                  {isFull &&
                    `You have chosen ${MAX_INTERESTS} interests. Remove one to add another.`}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )
          }}
        />

        <FormField
          control={form.control}
          name='about'
          render={({ field }) => {
            const length = countCharacters(field.value)

            return (
              <FormItem>
                <FormLabel>About me</FormLabel>
                <FormControl>
                  <Textarea
                    className='min-h-26'
                    readOnly={isSaving}
                    {...field}
                  />
                </FormControl>
                <FormDescription
                  className={cn(length > MAX_ABOUT && 'text-destructive')}
                >
                  {length === 0
                    ? `Up to ${MAX_ABOUT} characters`
                    : `${length}/${MAX_ABOUT}`}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )
          }}
        />

        <SettingField
          control={form.control}
          name='isDiscoverable'
          label='Show me in partner search'
          description='Your current chats keep working when this is off.'
          isReadOnly={isSaving}
        />
        <SettingField
          control={form.control}
          name='showsPresence'
          label='Show when I am online'
          description='Only people you chat with can see it.'
          isReadOnly={isSaving}
        />

        {hasFailed && <SaveFailedAlert onRetry={retry} />}

        <div className='flex flex-wrap justify-end gap-2'>
          <Button asChild variant='outline'>
            <Link href={ROUTES.partners}>Cancel</Link>
          </Button>
          <Button
            ref={saveButtonRef}
            type='submit'
            // Not `disabled`: that would drop the focus of the keyboard.
            aria-disabled={isSaving}
            className='aria-disabled:cursor-default aria-disabled:opacity-60'
          >
            {isSaving ? (
              <>
                <Loader2Icon className='animate-spin' aria-hidden='true' />
                Saving…
              </>
            ) : (
              'Save and find a partner'
            )}
          </Button>
        </div>
      </form>
    </Form>
  )
}
