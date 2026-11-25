import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import PhraseRegistration from '../src/PhraseRegistration'
import PracticeSession from '../src/PracticeSession'
import AiConsentHost from '../src/AiConsentHost'
import PrivacyNotice from '../src/PrivacyNotice'
import { savePhrase,readPhrases } from '../src/phraseStorage'
import type { StoredPhrase } from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'

const calls = { suggestions: 0, classifications:0, materials: 0, english: '',choice:'',saveCalls:0,cards:0 }
const panel = document.createElement('pre')
panel.setAttribute('role', 'status')
const refresh = () => { panel.textContent = JSON.stringify(calls) }
document.body.append(panel); refresh()
window.fetch = async (input, init) => {
  const body = JSON.parse(String(init?.body))
  if (/\/(suggest|draft)$/.test(String(input))) {
    calls.suggestions++; refresh()
    return Response.json({main:{english:'I ended up not going.',explanation:'最終的な結果を表します。',insight:{keyExpression:'end up + -ing',coreImage:'いろいろあった末の結果にたどり着く表現です。',usageNote:'予定や予想と違う結末を振り返るときに使えます。'}},alternatives:[{english:'In the end, I did not go.',explanation:'結論を強調します。',insight:{keyExpression:'in the end',coreImage:'経緯を経て最後にどうなったかに焦点を当てます。',usageNote:'話の結論をまとめるときに使えます。'}}]})
  }
  if(String(input).endsWith('/classify')){
    calls.classifications++;refresh()
    const pattern=body.english.includes('ended up')
    return Response.json({practiceType:pattern?'pattern':'reaction',targetExpression:pattern?'end up + -ing':body.english,replaceablePart:pattern?'動名詞句':'',explanation:'学びたい使い方に合わせて変更できます。',example:pattern?'I ended up buying it.':body.english})
  }
  if(new URLSearchParams(location.search).has('slow'))await new Promise(resolve=>setTimeout(resolve,1500))
  calls.materials++; calls.english=body.english;calls.choice=body.learning_choice?.practiceType??''; refresh()
  const reaction=(body.learning_choice?.practiceType??(body.english==='That makes sense.'?'reaction':'pattern'))==='reaction'
  const ended=body.english.includes('ended up')
  const structure=body.learning_choice?.targetExpression??(reaction?body.english:ended?'end up + -ing':'In the end + clause')
  const believe=body.english.includes('believe')
  const references=believe?['I believe it was Monday.','I believe it was Tuesday.','I believe it was Friday.','I believe it was Saturday.','I believe it was Sunday.']:ended?['I ended up buying it.','I ended up staying home.','I ended up changing my mind.','I ended up walking.','I ended up swimming.']:['In the end, I bought it.','In the end, I stayed at a hotel.','In the end, I chose the train.','In the end, I walked.','In the end, I swam.']
  const conversations=[{context:'同僚と予定を話している',partner:'Does that work for you?',prompt:'返答しましょう。',reference:body.english},{context:'友達と週末を話す',partner:'What happened?',prompt:'結果を伝えましょう。',reference:reaction?body.english:references[1]}]
  return Response.json({english:body.english,explanation:reaction?'納得を伝えるリアクションです。':'最終的な結果を表します。',practiceType:body.learning_choice?.practiceType??(reaction?'reaction':'pattern'),target_forms:reaction?[]:[believe?'i believe':ended?'ended up':'in the end'],targetExpression:structure,sentence_practice:{prompt:'相手に返答しましょう。',reference:body.english},variations:[1,2,3,4].map((i)=>({prompt:reaction?`説明を理解した場面${i}で納得を伝えましょう。`:`応用場面${i}を英語で伝えましょう。`,reference:reaction?body.english:references[i-1],structure})),conversation_practice:conversations[0],conversations})
}
const values = new Map<string,string>()
const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)}}
let failSave=new URLSearchParams(location.search).has('failSave')
export function Fixture() {
  const [phrase,setPhrase]=useState<StoredPhrase>()
  if(new URLSearchParams(location.search).has('privacy'))return <div className="app"><main className="main"><PrivacyNotice signedIn onBack={()=>{}}/></main></div>
  return <div className="app">{new URLSearchParams(location.search).has('consent')&&<AiConsentHost owner="fixture-consent"/>}<main className="main"><p className="form-note">ASA-53 モック検証 · 実API呼び出しなし</p>{phrase?<PracticeSession phrase={phrase} onHome={()=>setPhrase(undefined)}/>:<PhraseRegistration {...(new URLSearchParams(location.search).has('quota')?{aiAllowed:false,manualDefault:true,usage:{month:'2026-11-01',limit:30,used:30,api_calls:0,input_tokens:0,output_tokens:0}}:{})} onSave={(draft,saveId)=>{calls.saveCalls++;const stored=savePhrase(storage,draft,saveId);calls.cards=readPhrases(storage).length;refresh();if(failSave){failSave=false;throw new Error('Mock lost save response')}return stored}} onHome={()=>{}} onPractice={setPhrase}/>}</main></div>
}
createRoot(document.getElementById('root')!).render(<Fixture />)

