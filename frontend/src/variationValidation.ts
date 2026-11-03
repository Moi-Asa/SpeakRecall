import type { VariationPractice } from './api'

export function normalizeExerciseText(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[.!?。！？、,]/g, '')
}

// Keep paired prompts/references together; never fill missing content from the original.
export function distinctVariations(items: VariationPractice[], originalJapanese: string, originalEnglish: string, practiceType: string = 'pattern'): VariationPractice[] {
  const sameExpression = practiceType === 'reaction' || practiceType === 'fixed_phrase'
  const prompts = new Set([normalizeExerciseText(originalJapanese)])
  const references = new Set([normalizeExerciseText(originalEnglish)])
  return items.filter((item) => {
    const prompt = normalizeExerciseText(item.prompt)
    const reference = normalizeExerciseText(item.reference)
    if (!prompt || !reference || prompts.has(prompt) || (!sameExpression && references.has(reference))) return false
    prompts.add(prompt)
    references.add(reference)
    return true
  })
}


import type { PhraseSuggestion } from './api'
function normalizeForm(value: string): string {
  return (value.normalize('NFKC').toLowerCase().replace(/’/g, "'").match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []).join(' ')
}
export function hasValidLearningReferences(material: PhraseSuggestion): boolean {
  if (normalizeExerciseText(material.conversation_practice.partner) === normalizeExerciseText(material.conversation_practice.reference)) return false
  if (material.target_forms !== undefined && (!Array.isArray(material.target_forms) || material.target_forms.length > 8 || material.target_forms.some((form) => typeof form !== 'string' || !form.trim() || form.length > 500))) return false
  const answers = [material.sentence_practice.reference, ...(material.variations ?? []).map((item) => item.reference), material.conversation_practice.reference]
  if (material.practice_type === 'reaction' || material.practice_type === 'fixed_phrase') {
    return answers.every((answer) => normalizeExerciseText(answer) === normalizeExerciseText(material.english))
  }
  if (material.target_forms?.length) {
    const forms = material.target_forms.map(normalizeForm)
    if (forms.some((form) => form.length < 3 || ['the','you','and','are','was','can'].includes(form))) return false
    return [material.english, ...answers].every((answer) => forms.some((form) => ` ${normalizeForm(answer)} `.includes(` ${form} `)))
  }
  // Legacy pattern records have no anchor metadata; keep them readable.
  return true
}

