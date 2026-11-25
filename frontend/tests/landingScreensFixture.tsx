import {useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import BottomNav from '../src/BottomNav'
import Celebration from '../src/Celebration'
import PhraseRegistration from '../src/PhraseRegistration'
import PracticeSession from '../src/PracticeSession'
import {createInitialState} from '../src/practiceModel'
import {saveSession,browserCheckpointStorage} from '../src/practiceSessionStorage'
import {rememberVoiceAccess} from '../../shared/voiceAccessCache'
import {hasValidLearningReferences} from '../../shared/domain/variationValidation'
import type {StoredPhrase} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'

// Synthetic data only. This fixture is not included in the production build.
const pairs=[['結局家にいた。','I ended up staying home.'],['結局歩いて帰った。','I ended up walking home.'],['結局それを買った。','I ended up buying it.'],['結局考えを変えた。','I ended up changing my mind.'],['結局一時間待った。','I ended up waiting for an hour.']]
const conversations=[{context:'友達と週末を振り返っている。',partner:'Did you go out on Saturday?',prompt:'結局家にいたと伝えてください。',reference:'I ended up staying home.',practiceMethods:['context'] as ['context']},{context:'同僚と帰り道について話している。',partner:'How did you get home?',prompt:'結局歩いて帰ったと伝えてください。',reference:'I ended up walking home.',practiceMethods:['context'] as ['context']}]
const card:StoredPhrase={id:'public-synthetic-example',createdAt:'2026-11-14T00:00:00Z',japanese:'結局行かなかった。',english:'I ended up not going.',context:'',source:'ai',explanation:'いろいろあった末に、ある結果にたどり着く。',materials:{english:'I ended up not going.',explanation:'いろいろあった末に、ある結果にたどり着く。',target_structure:'end up + -ing',target_forms:['ended up'],exerciseVersion:2,sentence_practice:{prompt:'結局行かなかった。',reference:'I ended up not going.'},variations:pairs.map(([prompt,reference])=>({prompt,reference,structure:'end up + -ing',practiceMethods:['expansion']})),conversation_practice:conversations[0],conversations}}
if(!hasValidLearningReferences(card.materials!))throw Error('Invalid public demo material')
// registration, review, application and done are the pictures on the public page.
const screen=new URLSearchParams(location.search).get('screen')??'registration'
const owner='public-landing-fixture'
const state=createInitialState('flashcard',card,true)
rememberVoiceAccess(owner,{enabled:true,reason:null,max_seconds:15})
if(screen==='review'||screen==='application'){
 const variation=screen==='application'
 saveSession(browserCheckpointStorage,owner,'review',card,true,'00000000-0000-4000-8000-000000000083',{...state,...(variation?{kind:'variation',exercise:state.lesson.variations[0],stage:'fluency',phase:'revealed',referenceSeen:true}:{})})
}
window.fetch=async()=>{throw Error('Public screenshot fixture forbids network requests')}
/** Stops the burst at one moment, so the picture is the same every time. */
function Done(){
 useEffect(()=>{const timer=setTimeout(()=>document.getAnimations().forEach(run=>{run.pause();run.currentTime=1050}),50);return()=>clearTimeout(timer)},[])
 return <section className="review-empty review-done"><Celebration burst/><div className="review-done-text"><h1>復習完了</h1><p>今の復習はすべて終わりました。</p></div><button className="button button-secondary">フレーズ一覧</button></section>
}
function Screen(){
 useEffect(()=>{
  const field=document.querySelector<HTMLTextAreaElement>('#phrase-input')
  if(screen==='registration'&&field){Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(field,card.japanese);field.dispatchEvent(new Event('input',{bubbles:true}));field.blur()}
 },[])
 if(screen==='done')return <Done/>
 if(screen==='registration')return <PhraseRegistration onSave={()=>card} onPractice={()=>{}} onHome={()=>{}}/>
 return <PracticeSession compact phrase={card} sessionOwner={owner} sessionKind="review" scheduledSession onHome={()=>{}} onSkip={()=>{}} aiAllowed={false}/>
}
createRoot(document.getElementById('root')!).render(<div className="app paged-app"><header className="header"><a className="brand">SpeakRecall</a></header><main className="main"><Screen/></main><BottomNav current={screen==='registration'?'add':'review'} onHome={()=>{}} onAdd={()=>{}} onPhrases={()=>{}}/></div>)
