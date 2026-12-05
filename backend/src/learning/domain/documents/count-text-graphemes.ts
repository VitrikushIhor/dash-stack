/// <reference lib="es2022.intl" />

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

export function countTextGraphemes(text: string): number {
  let count = 0;
  const segments = segmenter.segment(text)[Symbol.iterator]();
  while (!segments.next().done) {
    count += 1;
  }
  return count;
}
