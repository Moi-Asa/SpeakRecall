// Development-only UI fixture. No AI requests and no writes to the real phrase library.
import React from 'react'
import { createRoot } from 'react-dom/client'
import PracticeSession from '../src/PracticeSession'
import { readPhrases, savePhrase } from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'

let saved: string | null = null
const storage = { getItem: () => saved, setItem: (_key: string, value: string) => saved = value }
if (!readPhrases(storage).length) savePhrase(storage, {
  japanese: '結局行かなかった', context: '週末の出来事を友達に話している', english: 'I ended up not going.', explanation: 'end up + -ingで最終的な結果を表します。',
  materials: {
    english: 'I ended up not going.', explanation: 'end up + -ingで最終的な結果を表します。', target_structure: 'end up + -ing',
    sentence_practice: { prompt: '結局行かなかった', reference: 'I ended up not going.' },
    variations: [
      { prompt: '結局それを買った', reference: 'I ended up buying it.', structure: 'end up + -ing' },
      { prompt: '結局家にいた', reference: 'I ended up staying home.', structure: 'end up + -ing' },
      { prompt: '結局考えが変わった', reference: 'I ended up changing my mind.', structure: 'end up + -ing' },
      { prompt: '結局歩いた', reference: 'I ended up walking.', structure: 'end up + -ing' },
      { prompt: '結局泳いだ', reference: 'I ended up swimming.', structure: 'end up + -ing' },
    ],
    conversations: [{ context: '出張後、同僚に予定がどう変わったか話す', partner: 'Did you take the train?', prompt: '結局バスに乗ったと答えましょう。', reference: 'I ended up taking the bus.' }, {context:'週末の予定を友達に伝える',partner:'Did you go out?',prompt:'結局家にいたと答えましょう。',reference:'I ended up staying home.'}],
    conversation_practice: { context: '出張後、同僚に予定がどう変わったか話す', partner: 'Did you take the train?', prompt: '結局バスに乗ったと答えましょう。', reference: 'I ended up taking the bus.' },
  },
})
const phrase = readPhrases(storage)[0]
createRoot(document.getElementById('root')!).render(<div className="app"><main className="main"><p className="form-note">ASA-51 · モック検証（実API呼び出しなし）</p><PracticeSession phrase={phrase} onHome={() => { document.getElementById('root')!.textContent = '検証完了' }} /></main></div>)
