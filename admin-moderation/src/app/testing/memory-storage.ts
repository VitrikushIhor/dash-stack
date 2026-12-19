/** In-memory `Storage` for specs; `failWrites` simulates a full or blocked `localStorage`. */
export class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>()
  failWrites = false

  get length(): number {
    return this.values.size
  }
  clear(): void {
    this.values.clear()
  }
  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }
  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null
  }
  removeItem(key: string): void {
    this.values.delete(key)
  }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('Quota exceeded', 'QuotaExceededError')
    this.values.set(key, value)
  }
}
