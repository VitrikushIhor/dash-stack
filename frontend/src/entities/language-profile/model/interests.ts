import { Interest } from '@/shared/api/social-api'

export const INTERESTS = Object.values(Interest)

export function getInterestLabel(interest: Interest): string {
  return `${interest[0]}${interest.slice(1).toLowerCase()}`
}
