import { InjectionToken, inject } from '@angular/core'
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals'
import { SESSION_STORAGE_KEYS } from '../../../shared/api'
import { addRecentlyOpened, parseRecentlyOpened, type RecentlyOpenedItem } from '../model'

export const RECENTLY_OPENED_STORAGE_KEY = SESSION_STORAGE_KEYS.recentlyOpened

/** Where "Recently opened" lives: this browser's `localStorage` only (logic map §3). */
export const RECENTLY_OPENED_STORAGE = new InjectionToken<Storage | null>(
  'RECENTLY_OPENED_STORAGE',
  {
    providedIn: 'root',
    factory: () => {
      try {
        return globalThis.localStorage ?? null
      } catch {
        return null
      }
    },
  }
)

type RecentlyOpenedState = { items: RecentlyOpenedItem[] }

/**
 * "Recently opened" on Find content: up to 10 tests or topics, newest first, persisted to
 * `localStorage`. Storage failures (private mode, quota, blocked storage) keep the in-memory list.
 */
export const RecentlyOpenedStore = signalStore(
  withState<RecentlyOpenedState>({ items: [] }),
  withMethods((store) => {
    const storage = inject(RECENTLY_OPENED_STORAGE)

    function read(): RecentlyOpenedItem[] {
      try {
        return parseRecentlyOpened(storage?.getItem(RECENTLY_OPENED_STORAGE_KEY) ?? null)
      } catch {
        return []
      }
    }

    function write(items: readonly RecentlyOpenedItem[]): void {
      try {
        if (items.length === 0) storage?.removeItem(RECENTLY_OPENED_STORAGE_KEY)
        else storage?.setItem(RECENTLY_OPENED_STORAGE_KEY, JSON.stringify(items))
      } catch {
        // Storage is unavailable or full: the list still works for this page.
      }
    }

    return {
      load(): void {
        patchState(store, { items: read() })
      },
      add(item: RecentlyOpenedItem): void {
        const items = addRecentlyOpened(store.items(), item)
        patchState(store, { items })
        write(items)
      },
      clear(): void {
        patchState(store, { items: [] })
        write([])
      },
    }
  }),
  withHooks({ onInit: (store) => store.load() })
)
