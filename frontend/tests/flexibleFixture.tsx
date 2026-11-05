import React from 'react'
import {createRoot} from 'react-dom/client'
import PracticeSession from '../src/PracticeSession'
import samples from '../../scripts/evals/curated_v2.json'
import type {StoredPhrase} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'
const card={...samples[0],id:'asa60-fixture',hasReviewed:true,createdAt:'2026-11-05T00:00:00Z'} as StoredPhrase
createRoot(document.getElementById('root')!).render(<main className="app"><p>ASA-60 モック · 実API呼び出しなし</p><PracticeSession phrase={card} compact sessionKind="review" scheduledSession onHome={()=>{}} aiAllowed={false}/></main>)
