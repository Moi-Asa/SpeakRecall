import {validQuestionMetadata,validMethods} from './grammar.ts'
import type { VariationPractice } from './api'

export function normalizeExerciseText(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[.!?。！？、,]/g, '')
}

// Keep paired prompts/references together; never fill missing content from the original.
export function distinctVariations(items: VariationPractice[], originalJapanese: string, originalEnglish: string, practiceType: string = 'pattern'): VariationPractice[] {
  const sameExpression = practiceType === 'reaction' || practiceType === 'fixed_phrase'
  const flexible=items.some(item=>item?.practiceMethods?.length)
  const prompts = new Set([normalizeExerciseText(originalJapanese)])
  const references = new Set(flexible?[]:[normalizeExerciseText(originalEnglish)])
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (!item || typeof item.prompt !== 'string' || typeof item.reference !== 'string') return false
    const prompt = normalizeExerciseText(item.prompt)
    const reference = normalizeExerciseText(item.reference)
    if (!prompt || !reference || prompts.has(prompt) || ((flexible||!sameExpression) && references.has(reference))) return false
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
  const pair = (item: unknown): item is {prompt:string;reference:string} => {
    if (!item || typeof item !== 'object') return false
    const value = item as Record<string,unknown>
    return typeof value.prompt === 'string' && !!value.prompt.trim() && typeof value.reference === 'string' && !!value.reference.trim()
  }
  if (!pair(material.sentence_practice) || !pair(material.conversation_practice) ||
      typeof material.conversation_practice.context !== 'string' || typeof material.conversation_practice.partner !== 'string') return false
  if (material.variations !== undefined && (!Array.isArray(material.variations) || material.variations.some(item => !pair(item) || typeof item.structure !== 'string'))) return false
  if (material.variations?.length === 5 && !material.conversations) return false
  const conversations = material.conversations
  if (conversations !== undefined) {
    if (!Array.isArray(conversations) || conversations.length !== 2 || conversations.some(item =>
      !pair(item) || typeof item.context !== 'string' || typeof item.partner !== 'string' ||
      item.context.length > 80 || item.prompt.length > 100 || item.partner.length > 200 ||
      normalizeExerciseText(item.partner) === normalizeExerciseText(item.reference))) return false
    if (new Set(conversations.map(item => normalizeExerciseText(item.prompt))).size !== 2 ||
        new Set(conversations.map(item => normalizeExerciseText(item.context))).size !== 2) return false
    const fields = ['context','partner','prompt','reference'] as const
    if (fields.some(key => conversations[0][key] !== material.conversation_practice[key])) return false
  }
  if (normalizeExerciseText(material.conversation_practice.partner) === normalizeExerciseText(material.conversation_practice.reference)) return false
  if (material.target_forms !== undefined && (!Array.isArray(material.target_forms) || material.target_forms.length > 8 || material.target_forms.some((form) => typeof form !== 'string' || !form.trim() || form.length > 500))) return false
  const questions=[...(material.variations??[]),...(material.conversations??[material.conversation_practice])]
  if ((material.variations??[]).some(item=>!validQuestionMetadata(item,'application',material.exerciseVersion===2)) || (material.conversations??[material.conversation_practice]).some(item=>!validQuestionMetadata(item,'conversation'))) return false
  const ids=questions.flatMap(item=>item.question_id?[item.question_id]:[])
  if(new Set(ids).size!==ids.length)return false
  const answers = [material.sentence_practice.reference, ...(material.variations ?? []).map((item) => item.reference), material.conversation_practice.reference, ...(material.conversations ?? []).map(item => item.reference)]
  if(material.exerciseVersion!=null&&material.exerciseVersion!==2)return false
  if(material.exerciseVersion===2){
   if(material.sentence_practice.reference!==material.english)return false
   if(!material.target_forms?.length||questions.some(item=>!validMethods(item.practiceMethods)||!item.practiceMethods.length))return false
   if(new Set((material.variations??[]).map(item=>normalizeExerciseText(item.reference))).size!==(material.variations??[]).length)return false
  }
  if (material.exerciseVersion!==2&&(material.practice_type === 'reaction' || material.practice_type === 'fixed_phrase')) {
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

