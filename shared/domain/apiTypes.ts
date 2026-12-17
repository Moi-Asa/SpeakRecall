import type {ExpressionInsight, SavedExpressionInsight} from './expressionInsight.ts'
import type {QuestionMetadata} from './grammar.ts'
import type { PracticeType, LegacyPracticeType } from './practiceTypes.ts'
export type { PracticeType } from './practiceTypes.ts'
export type HealthResponse = { status: 'healthy'; service: 'speakrecall-api' }
export type SentencePractice = { prompt: string; reference: string }
export type VariationPractice = SentencePractice & QuestionMetadata & { structure: string;category?:'application'|null }
export type ConversationPractice = SentencePractice & QuestionMetadata & { context: string; partner: string;category?:'conversation'|null }

export type PhraseSuggestion = { exerciseVersion?:2|null; promptLanguage?:"ja"|"en"|"paraphrase"; paraphraseLevel?:"b1"|"b2"|"c1"; paraphraseBase?:string; expressionInsight?: SavedExpressionInsight; english: string; explanation: string; target_structure: string; sentence_practice: SentencePractice; conversation_practice: ConversationPractice; variations?: VariationPractice[]; conversations?: ConversationPractice[]; practice_type?: LegacyPracticeType; target_forms?: string[] }
export type LearningChoice={practiceType:PracticeType;targetExpression:string;replaceablePart:string}
export type ClassificationProposal=LearningChoice&{explanation:string;example:string}
export type ExpressionOption = { insight?: ExpressionInsight|null; english: string; explanation: string }
export type ExpressionSuggestions = { main: ExpressionOption; alternatives: ExpressionOption[] }
