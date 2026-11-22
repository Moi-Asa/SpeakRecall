import {designTokens} from './designTokens.ts';
import { practiceReducer } from "./domain/practiceModel.ts";
import type { PracticeState, BinaryRating } from "./domain/practiceModel.ts";
export type VoiceAccess = {
  enabled: boolean;
  reason: string | null;
  max_seconds: number;
};
export type VoiceAssessment = {
  meaning: "correct" | "incorrect" | "uncertain";
  grammar: "correct" | "needs_work" | "uncertain";
  target: "used" | "missing" | "not_required" | "uncertain";
  confidence: "high" | "low";
  feedback: string;
  mistake?: string;
  improvement?: string;
  nuance?: string;
  label: string;
  recommended_rating: BinaryRating | null;
};
export function voiceFeedbackDetails(result:VoiceAssessment) {
  return result.label==='Bad'&&result.mistake?.trim()&&result.improvement?.trim()
    ? {mistake:result.mistake.trim(),improvement:result.improvement.trim()}:null;
}
export function voiceNuance(result:VoiceAssessment) {
  return result.label==='Good'?result.nuance?.trim()||null:null;
}
// AI is an assist: only the user's confirmation enters the existing binary history.
export function applyVoiceRating(
  state: PracticeState,
  value: BinaryRating,
  practicedAt: string,
) {
  if (state.phase === "complete") return state;
  return practiceReducer(practiceReducer(state, { type: "reveal" }), {
    type: "rate",
    value,
    practicedAt,
  });
}

export function voiceGradeColor(label: string): string | undefined {
  return ({ Perfect: designTokens.colors.perfect, Good: designTokens.colors.good, Bad: designTokens.colors.bad } as Record<string, string>)[label];
}

export type DemoVoiceQuestion = {
  prompt: string; reference: string; target: string; forms: string[];
  practice_type: string; context: string; partner: string;
};
