// Development-only UI fixture. No AI requests and no writes to the real phrase library.
import React from 'react'
import { createRoot } from 'react-dom/client'
import PracticeSession from '../src/PracticeSession'
import { readPhrases, savePhrase } from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'

const key = 'speakrecall.qa.asa23.v1'
const storage = { getItem: () => localStorage.getItem(key), setItem: (_key: string, value: string) => localStorage.setItem(key, value) }
if (!readPhrases(storage).length) savePhrase(storage, {
  japanese: '結局行かなかった', context: '週末の出来事を友達に話している', english: 'I ended up not going.', explanation: 'end up + -ingで最終的な結果を表します。',
  materials: {
    english: 'I ended up not going.', explanation: 'end up + -ingで最終的な結果を表します。', target_structure: 'end up + -ing',
    sentence_practice: { prompt: '結局行かなかった', reference: 'I ended up not going.' },
    variations: [
      { prompt: '結局それを買った', reference: 'I ended up buying it.', structure: 'end up + -ing' },
      { prompt: '結局家にいた', reference: 'I ended up staying home.', structure: 'end up + -ing' },
      { prompt: '結局考えが変わった', reference: 'I ended up changing my mind.', structure: 'end up + -ing' },
    ],
    conversation_practice: { context: '出張後、同僚に予定がどう変わったか話す', partner: 'Did you take the train?', prompt: '結局バスに乗ったと答えましょう。', reference: 'I ended up taking the bus.' },
  },
})
const phrase = readPhrases(storage)[0]
createRoot(document.getElementById('root')!).render(<div className="app"><main className="main"><p className="form-note">ASA-23 · モック検証（実API呼び出しなし）</p><PracticeSession phrase={phrase} onHome={() => { document.getElementById('root')!.textContent = '検証完了' }} /></main></div>)
