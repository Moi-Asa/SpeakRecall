export type PracticeType = 'reaction' | 'pattern' | 'vocabulary'
export type LegacyPracticeType = PracticeType | 'fixed_phrase'
export function normalizePracticeType(value?: LegacyPracticeType): PracticeType {
  return value === 'fixed_phrase' ? 'reaction' : value ?? 'pattern'
}
