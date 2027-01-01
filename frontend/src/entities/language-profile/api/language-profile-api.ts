import { type HttpClient } from '@/shared/api'
import {
  type GetMyProfileData,
  type SaveMyProfileData,
  socialApi,
} from '@/shared/api/social-api'
import type { LanguageProfile, LanguageProfileInput } from '../model/types'

const MY_PROFILE_PATH: GetMyProfileData['url'] & SaveMyProfileData['url'] =
  '/v1/me/profile'

export const createLanguageProfileApi = (client: HttpClient) => ({
  getMine: (): Promise<LanguageProfile> =>
    client.get<LanguageProfile>(MY_PROFILE_PATH),
  saveMine: (profile: LanguageProfileInput): Promise<LanguageProfile> =>
    client.put<LanguageProfile, LanguageProfileInput>(MY_PROFILE_PATH, profile),
})

export const languageProfileApi = createLanguageProfileApi(socialApi)
