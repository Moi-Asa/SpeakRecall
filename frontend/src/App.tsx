import {useCallback,useEffect,useRef,useState} from 'react'
import './App.css'
import BottomNav from './BottomNav'
import PrivacyNotice from './PrivacyNotice'
import {authConfigured,supabase} from './auth'
import {watchSession} from './authSession'
import AuthScreen from './AuthScreen'
import AccessDenied from './AccessDenied'
import PhraseRegistration from './PhraseRegistration'
import ManualCardForm from './ManualCardForm'
import PracticeSession from './PracticeSession'
import {readPhrases,savePhrase,updatePhraseMaterials,editManualPhrase,deletePhrase,saveLocalAttempts,PHRASE_STORAGE_KEY} from './phraseStorage'
import type {PhraseDraft,StoredPhrase,SavedAttempt} from './phraseStorage'
import type {PhraseSuggestion} from './api'
import {hasValidLearningReferences} from './variationValidation'
import * as cloud from './cloudApi'
import MyPhrases from './MyPhrases'
import PhraseDetail from './PhraseDetail'
import ReclassifyPhrase from './ReclassifyPhrase'
import {dueCards} from './reviewQueue'

function localLibrary(){try{return {phrases:readPhrases(localStorage),error:''}}catch{return {phrases:[] as StoredPhrase[],error:'このブラウザの保存データを読み込めません。元のデータは変更していません。'}}}
export default function App(){
 const [user,setUser]=useState<string|null>(null),[authReady,setAuthReady]=useState(!authConfigured),[loading,setLoading]=useState(authConfigured)
 const [access,setAccess]=useState<'checking'|'allowed'|'denied'|'error'>(authConfigured?'checking':'allowed')
 const [library,setLibrary]=useState(localLibrary),[legacy]=useState(localLibrary),[usage,setUsage]=useState<cloud.Usage|null>(null)
 const [screen,setScreen]=useState<'home'|'add'|'practice'|'edit'|'library'|'review-done'|'detail'|'classify'|'privacy'>('home'),[selectedId,setSelectedId]=useState<string|null>(null),[practicePhrase,setPracticePhrase]=useState<StoredPhrase>()
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[migrated,setMigrated]=useState(false)
 const [queue,setQueue]=useState<StoredPhrase[]>([]),[queueIndex,setQueueIndex]=useState(0),[scheduled,setScheduled]=useState(false)
 const heading=useRef<HTMLHeadingElement>(null),actor=useRef(user)
 const [clock,setClock]=useState(()=>Date.now())
 useEffect(()=>{actor.current=user},[user])
 useEffect(()=>{
  if(!supabase)return
  return watchSession(supabase.auth,id=>{
   actor.current=id;setUser(id);setAccess(id?'checking':'allowed');setLibrary({phrases:[],error:''});setScreen('home');setSelectedId(null);setUsage(null);setLoading(Boolean(id));setAuthReady(true);setMigrated(false);setPracticePhrase(undefined);setQueue([]);setQueueIndex(0);setMessage('')
  },()=>setMessage('ログイン状態を確認できませんでした。もう一度ログインしてください。'))
 },[])
 const refresh=useCallback(async()=>{
  if(!authConfigured){setLibrary(localLibrary());setClock(Date.now());return}
  if(!user)return
  const owner=user;setLoading(true);setClock(Date.now())
  try{
   const status=await cloud.getAccess();if(actor.current!==owner)return
   if(!status.allowed){setAccess('denied');setLibrary({phrases:[],error:''});setUsage(null);setMessage('');return}
   setAccess('allowed')
   const [phrases,nextUsage]=await Promise.all([cloud.listCards(),cloud.getUsage()]);if(actor.current!==owner)return;setLibrary({phrases,error:''});setUsage(nextUsage)}
  catch{if(actor.current===owner){setAccess('error');setLibrary({phrases:[],error:''});setUsage(null);setMessage('利用権限やカードを確認できませんでした。ログイン済みの状態を保っています。接続とバックエンド設定を確認してください。')}}
  finally{if(actor.current===owner)setLoading(false)}
 },[user])
 useEffect(()=>{void Promise.resolve().then(refresh)},[refresh])
 useEffect(()=>{heading.current?.focus()},[screen])
 useEffect(()=>{const tick=()=>setClock(Date.now());const timer=window.setInterval(tick,30000);window.addEventListener('focus',tick);return()=>{clearInterval(timer);window.removeEventListener('focus',tick)}},[])
 useEffect(()=>{
  function sync(event:StorageEvent){if(!authConfigured&&(event.key===PHRASE_STORAGE_KEY||event.key===null))setLibrary(localLibrary())}
  function usageChanged(){if(user)void cloud.getUsage().then(next=>{if(actor.current===user)setUsage(next)}).catch(()=>{})}
  window.addEventListener('storage',sync);window.addEventListener('usage-changed',usageChanged)
  return()=>{window.removeEventListener('storage',sync);window.removeEventListener('usage-changed',usageChanged)}
 },[user])
 const phrases=library.phrases,selected=phrases.find(phrase=>phrase.id===selectedId)??phrases[0]
 const aiAllowed=Boolean(access==='allowed'&&user&&usage&&usage.used<usage.limit)
 async function store(draft:PhraseDraft,saveId?:string){
  const owner=user,stored=authConfigured?await cloud.createCard(draft,saveId):savePhrase(localStorage,draft,saveId)
  if(authConfigured&&actor.current!==owner)throw new Error('Session changed')
  setLibrary(previous=>({phrases:[stored,...previous.phrases.filter(item=>item.id!==stored.id)],error:''}));setSelectedId(stored.id)
  return stored
 }
 function practice(phrase:StoredPhrase,changesSchedule=true){setQueue([]);setQueueIndex(0);setScheduled(changesSchedule);setPracticePhrase(phrase);setScreen('practice');setMessage('')}
 async function startReview(){
  if(busy)return;setBusy(true);setMessage('')
  const owner=user
  try{
   const cards=authConfigured?await cloud.listCards():readPhrases(localStorage)
   if(actor.current!==owner)return
   setLibrary({phrases:cards,error:''});setClock(Date.now())
   const snapshot=dueCards(cards)
   if(snapshot.length===0)return
   setQueue(snapshot);setQueueIndex(0);setScheduled(true);setPracticePhrase(snapshot[0]);setScreen('practice')
  }catch{setMessage('復習対象を取得できませんでした。接続を確認してください。')}finally{setBusy(false)}
 }
 function advance(){
  if(queueIndex+1<queue.length){setPracticePhrase(queue[queueIndex+1]);setQueueIndex(queueIndex+1)}
  else{setScreen('review-done');setPracticePhrase(undefined);setClock(Date.now())}
 }
 async function updateMaterials(id:string,materials:PhraseSuggestion){
  let updated:StoredPhrase
  if(authConfigured){const original=phrases.find(item=>item.id===id);if(!original)throw new Error();updated=await cloud.editCard(id,{...original,materials,explanation:materials.explanation})}
  else updated=updatePhraseMaterials(localStorage,id,materials)
  setLibrary(previous=>({phrases:previous.phrases.map(item=>item.id===id?updated:item),error:''}));setPracticePhrase(updated);return updated
 }
 async function persistAttempts(attempts:SavedAttempt[],complete:boolean){
  if(!practicePhrase)return
  if(authConfigured)await cloud.saveAttempts(practicePhrase.id,attempts,complete,scheduled)
  else{saveLocalAttempts(localStorage,practicePhrase.id,attempts,complete,scheduled);setLibrary(localLibrary())}
 }
 const loadHistory=useCallback(async(offset:number):Promise<SavedAttempt[]>=>{
  if(!selectedId)return []
  if(authConfigured)return cloud.listAttempts(selectedId,offset)
  return [...(readPhrases(localStorage).find(card=>card.id===selectedId)?.attempts??[])].sort((a,b)=>b.practiced_at.localeCompare(a.practiced_at)).slice(offset,offset+50)
 },[selectedId])
 async function edit(draft:PhraseDraft){
  if(!selected)throw new Error()
  const updated=authConfigured?await cloud.editCard(selected.id,draft):editManualPhrase(localStorage,selected.id,draft)
  setLibrary(previous=>({phrases:previous.phrases.map(item=>item.id===updated.id?updated:item),error:''}));return updated
 }
 async function remove(card:StoredPhrase){
  if(authConfigured)await cloud.deleteCard(card.id);else deletePhrase(localStorage,card.id)
  setLibrary(previous=>({phrases:previous.phrases.filter(item=>item.id!==card.id),error:''}));setSelectedId(null)
 }
 async function migrate(){
  if(!user||busy)return;setBusy(true);setMessage('')
  try{
   for(const phrase of legacy.phrases){
    const valid=Boolean(phrase.materials&&phrase.english===phrase.materials.english&&hasValidLearningReferences(phrase.materials)&&[3,5].includes(phrase.materials.variations?.length??0))
    await cloud.createCard({...phrase,source:valid?(phrase.source??'ai'):'manual',materials:valid?phrase.materials:null,explanation:valid?phrase.explanation:''},phrase.id)
   }
   setMigrated(true);await refresh();setMessage('移行しました。元のブラウザ保存データは残しています。')
  }catch{setMessage('移行を完了できませんでした。元データは残っています。再試行しても同じカードは重複しません。')}
  finally{setBusy(false)}
 }
 async function logout(){
  if(!supabase||busy)return
  setBusy(true);setMessage('')
  try{const {error}=await supabase.auth.signOut();if(error)throw new Error()}
  catch{setMessage('ログアウトできませんでした。接続を確認して、もう一度お試しください。')}
  finally{setBusy(false)}
 }
 async function home(){setScreen('home');setPracticePhrase(undefined);await refresh()}
 return <div className="app"><header className="header"><a className="brand" href="#" onClick={event=>{event.preventDefault();void home()}}>SpeakRecall</a></header><main className="main">
 {screen==='privacy'?<PrivacyNotice signedIn={Boolean(user)} onBack={()=>{void home()}}/>:!authReady?<p className="form-note">ログイン状態を確認中…</p>:authConfigured&&!user?<AuthScreen/>:loading||access==='checking'?<p className="form-note">利用権限・カードを確認中…</p>:user&&access==='denied'?<AccessDenied busy={busy} onRetry={()=>{void refresh()}} onLogout={()=>{void logout()}}/>:user&&access==='error'?<section><h1 className="small-heading">接続を確認してください</h1><div className="actions"><button className="button button-primary" onClick={()=>{void refresh()}}>再試行</button><button className="button button-secondary" onClick={()=>{void logout()}}>Log out</button></div></section>:screen==='home'?<section>
 <h1 ref={heading} tabIndex={-1}>Today's Review</h1>
 {!authConfigured&&<p className="home-notice">Supabase未設定のローカルモードです。手動カードはこのブラウザに保存します。AI生成とクラウド保存は設定・ログイン後に利用できます。</p>}
 {usage&&<p className="review-summary">Free · AI cards {usage.used} / {usage.limit}（今月）</p>}
 <p className="review-count">{dueCards(phrases,new Date(clock)).length} phrases</p>{dueCards(phrases,new Date(clock)).length===0&&<p className="form-note">You're all caught up!</p>}
 {user&&!migrated&&legacy.phrases.length>0&&<div className="missing-materials home-notice"><p>このブラウザの{legacy.phrases.length}枚を現在のアカウントに移行できます。元データは残します。教材不足・不整合のカードは手動カードとして移行します。</p><button className="button button-secondary" disabled={busy} onClick={()=>{void migrate()}}>確認してクラウドに移行</button></div>}
 {library.error&&<p className="form-error" role="alert">{library.error}</p>}
 <div className="actions"><button className="button button-primary start-practice" disabled={busy||Boolean(library.error)||dueCards(phrases,new Date(clock)).length===0} onClick={()=>{void startReview()}}>Start Practice →</button><button className="button button-secondary" onClick={()=>{setScreen('add');setMessage('')}}>+ Add Phrase</button><button className="text-button" onClick={()=>setScreen('library')}>My Phrases →</button></div>
 </section>:screen==='library'?<MyPhrases cards={phrases} onHome={()=>{void home()}} onPractice={card=>practice(card,false)} onEdit={card=>{setSelectedId(card.id);setScreen('edit')}} onDelete={remove} onDetail={card=>{setSelectedId(card.id);setScreen('detail')}}/>:screen==='detail'&&selected?<PhraseDetail key={selected.id} card={selected} load={loadHistory} onBack={()=>setScreen('library')} onReclassify={aiAllowed?()=>setScreen('classify'):undefined}/>:screen==='classify'&&selected?<ReclassifyPhrase key={selected.id} card={selected} onSave={materials=>updateMaterials(selected.id,materials)} onDone={()=>setScreen('detail')}/>:screen==='review-done'?<section><h1>All done!</h1><p className="form-note">{queue.length}枚の復習が完了しました。</p><button className="button button-primary" onClick={()=>{void home()}}>← Home</button></section>:screen==='add'?<><p className="form-note">ManualはAI枠を使いません。AI枠は生成開始時に1枚分を確保し、キャンセル・エラーでも戻りません。</p><PhraseRegistration onSave={store} onPractice={card=>practice(card)} onHome={()=>{void home()}} aiAllowed={aiAllowed} manualDefault={!aiAllowed}/></>:screen==='edit'&&selected?<ManualCardForm initial={selected} onSave={edit} onPractice={card=>practice(card,false)} onHome={()=>{void home()}}/>:<><p className="form-note">{queue.length>0?`${queueIndex+1} / ${queue.length} phrases`:scheduled?'初回の復習':'個別練習 · 復習予定は変更しません'}</p><PracticeSession key={practicePhrase?.id} phrase={practicePhrase} onMaterialsUpdated={updateMaterials} onAttempts={persistAttempts} onComplete={queue.length>0?advance:undefined} aiAllowed={aiAllowed} onHome={()=>{void home()}}/></>}
 {message&&<p className="form-note" role="status">{message}</p>}
 {!user&&screen!=='privacy'&&<button className="text-button privacy-link" onClick={()=>setScreen('privacy')}>Privacy</button>}
 </main>{authReady&&(!authConfigured||user)&&<BottomNav current={screen} onHome={()=>{void home()}} onPhrases={()=>{setScreen('library');setMessage('')}} onPrivacy={()=>setScreen('privacy')} onLogout={user?()=>{void logout()}:undefined}/>}</div>
}

