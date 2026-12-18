import '@testing-library/jest-dom/vitest'

class ResizeObserverStub {
  observe(): void {
    // jsdom has no layout, so nothing is ever observed
  }
  unobserve(): void {
    // see observe()
  }
  disconnect(): void {
    // see observe()
  }
}

globalThis.ResizeObserver ??= ResizeObserverStub

Element.prototype.scrollIntoView ??= () => undefined
