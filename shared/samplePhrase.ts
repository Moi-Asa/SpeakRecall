import type {PhraseDraft} from './domain/phraseStorage.ts';
/** One ready-made card for an empty library. Nothing is generated, so it uses no AI allowance. */
export const SAMPLE_PHRASE_ID='speakrecall-sample-v1';
// Plain JSON: a backend test checks it with the same rules as saved cards.
export const samplePhrase:PhraseDraft={
 "japanese": "結局行かなかった。",
 "english": "I ended up not going.",
 "context": "",
 "source": "ai",
 "explanation": "いろいろあった末に、ある結果になったことを表します。",
 "materials": {
  "expressionInsight": {
   "english": "I ended up not going.",
   "keyExpression": "end up + -ing",
   "coreImage": "いろいろあった末に、ある結果にたどり着く。",
   "usageNote": "予定や予想と違う結末を振り返るときに使います。"
  },
  "english": "I ended up not going.",
  "explanation": "いろいろあった末に、ある結果になったことを表します。",
  "target_structure": "end up + -ing",
  "practice_type": "pattern",
  "target_forms": [
   "ended up"
  ],
  "sentence_practice": {
   "prompt": "結局行かなかった。",
   "reference": "I ended up not going."
  },
  "variations": [
   {
    "prompt": "結局家にいた。",
    "reference": "I ended up staying home.",
    "structure": "end up + -ing"
   },
   {
    "prompt": "結局歩いて帰った。",
    "reference": "I ended up walking home.",
    "structure": "end up + -ing"
   },
   {
    "prompt": "結局それを買った。",
    "reference": "I ended up buying it.",
    "structure": "end up + -ing"
   },
   {
    "prompt": "結局考えを変えた。",
    "reference": "I ended up changing my mind.",
    "structure": "end up + -ing"
   },
   {
    "prompt": "結局一時間待った。",
    "reference": "I ended up waiting for an hour.",
    "structure": "end up + -ing"
   }
  ],
  "conversation_practice": {
   "context": "友達と夕食の話をしている。",
   "partner": "What did you have for dinner?",
   "prompt": "結局ピザを頼んだと伝えてください。",
   "reference": "I ended up ordering pizza."
  },
  "conversations": [
   {
    "context": "友達と夕食の話をしている。",
    "partner": "What did you have for dinner?",
    "prompt": "結局ピザを頼んだと伝えてください。",
    "reference": "I ended up ordering pizza."
   },
   {
    "context": "同僚と帰り道について話している。",
    "partner": "Did you walk home last night?",
    "prompt": "結局タクシーに乗ったと伝えてください。",
    "reference": "I ended up taking a taxi."
   }
  ]
 }
};
