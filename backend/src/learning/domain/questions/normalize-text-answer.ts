export function normalizeTextAnswer(value: string): string {
  return value.normalize('NFC').trim().toLowerCase().normalize('NFC');
}
