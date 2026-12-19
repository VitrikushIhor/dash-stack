import { TestBed } from '@angular/core/testing'
import { describe, expect, it } from 'vitest'
import { MemoryStorage } from '../../../testing'
import type { RecentlyOpenedItem } from '../model'
import {
  RECENTLY_OPENED_STORAGE,
  RECENTLY_OPENED_STORAGE_KEY,
  RecentlyOpenedStore,
} from './recently-opened-store'

const TEST_ITEM: RecentlyOpenedItem = {
  kind: 'test',
  id: '8f2c1a9e-4b7d-4e21-9c3a-61d0b2f7a114',
  openedAt: '2026-12-19T10:00:00.000Z',
}
const TOPIC_ITEM: RecentlyOpenedItem = {
  kind: 'topic',
  id: '41b7e0c2-9a5f-4c3e-8d16-2f7a90c1e5b3',
  exerciseId: TEST_ITEM.id,
  openedAt: '2026-12-19T11:00:00.000Z',
}

describe('RecentlyOpenedStore', () => {
  function setup(storage: Storage | null) {
    TestBed.configureTestingModule({
      providers: [RecentlyOpenedStore, { provide: RECENTLY_OPENED_STORAGE, useValue: storage }],
    })
    return TestBed.inject(RecentlyOpenedStore)
  }

  describe('with localStorage', () => {
    it('should load the stored list', () => {
      const storage = new MemoryStorage()
      storage.setItem(RECENTLY_OPENED_STORAGE_KEY, JSON.stringify([TOPIC_ITEM, TEST_ITEM]))
      expect(setup(storage).items()).toEqual([TOPIC_ITEM, TEST_ITEM])
    })

    it('should save an added item first', () => {
      const storage = new MemoryStorage()
      const store = setup(storage)
      store.add(TEST_ITEM)
      store.add(TOPIC_ITEM)
      expect(store.items()).toEqual([TOPIC_ITEM, TEST_ITEM])
      expect(JSON.parse(storage.getItem(RECENTLY_OPENED_STORAGE_KEY) ?? '[]')).toEqual([
        TOPIC_ITEM,
        TEST_ITEM,
      ])
    })

    it('should clear the list and the stored value', () => {
      const storage = new MemoryStorage()
      storage.setItem(RECENTLY_OPENED_STORAGE_KEY, JSON.stringify([TEST_ITEM]))
      const store = setup(storage)
      store.clear()
      expect(store.items()).toEqual([])
      expect(storage.getItem(RECENTLY_OPENED_STORAGE_KEY)).toBeNull()
    })
  })

  describe('without usable storage', () => {
    it('should keep the list in memory when writing fails', () => {
      const storage = new MemoryStorage()
      storage.failWrites = true
      const store = setup(storage)
      store.add(TEST_ITEM)
      store.add(TOPIC_ITEM)
      expect(store.items()).toEqual([TOPIC_ITEM, TEST_ITEM])
    })

    it('should start empty when there is no storage', () => {
      const store = setup(null)
      expect(store.items()).toEqual([])
      store.add(TEST_ITEM)
      expect(store.items()).toEqual([TEST_ITEM])
    })
  })
})
