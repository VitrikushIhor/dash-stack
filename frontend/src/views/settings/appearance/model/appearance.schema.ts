import { z } from 'zod'
import { palettes } from '@/shared/lib/providers'

export const AppearanceTheme = {
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system',
} as const

export const appearanceFormSchema = z.object({
  theme: z.enum([
    AppearanceTheme.LIGHT,
    AppearanceTheme.DARK,
    AppearanceTheme.SYSTEM,
  ]),
  palette: z.enum(palettes),
})

export type AppearanceFormValues = z.infer<typeof appearanceFormSchema>
