import { type TestVisibility } from '../model'

export const VISIBILITY_ICONS: Record<TestVisibility, string> = {
  PUBLIC: 'lucideEye',
  UNLISTED: 'lucideLink',
  PRIVATE: 'lucideLock',
}
