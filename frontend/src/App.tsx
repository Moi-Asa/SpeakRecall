import {phraseTransition} from './phraseTransition';
import PhraseDetail from './PhraseDetail';
import {uiText as t,useUiLanguage} from "./uiLanguage";
import StreakStatus from './StreakStatus'
import useKeyboardViewport from './useKeyboardViewport'
import AccountMenu from './AccountMenu'
import ScreenFrame from './ScreenFrame'
import {duplicateAiCard} from './registrationLanguage'
import {rememberAttempts} from './rememberAttempts'
import {cachedLibrary,cacheLibrary,clearLibraryCache} from './libraryCache'
import type {GenerationInput} from './generationQueue'
import ServerGenerationStatus from './ServerGenerationStatus'
import AiConsentHost from './AiConsentHost'
import {retainInsight} from './expressionInsight.ts'
import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react'
import './App.css'
import BottomNav from './BottomNav'
import Guide from './Guide'
import {samplePhrase,SAMPLE_PHRASE_ID} from '../../shared/samplePhrase'
const PrivacyNotice=lazy(()=>import('./PrivacyNotice'))
import {authConfigured,supabase} from './auth'
import {watchSession} from './authSession'
const AuthScreen=lazy(()=>import('./AuthScreen'))
import AccessDenied from './AccessDenied'
const PhraseRegistration=lazy(()=>import('./PhraseRegistration'))
const ManualCardForm=lazy(()=>import('./ManualCardForm'))
const PracticeSession=lazy(()=>import('./PracticeSession'))
import {readPhrases,savePhrase,updatePhraseMaterials,editManualPhrase,deletePhrase,saveLocalAttempts,PHRASE_STORAGE_KEY} from './phraseStorage'
import type {PhraseDraft,StoredPhrase,SavedAttempt} from './phraseStorage'
import type {PhraseSuggestion} from './api'
import {hasValidLearningReferences} from './variationValidation'
import * as cloud from './cloudApi'
const MyPhrases=lazy(()=>import('./MyPhrases'))

const ReclassifyPhrase=lazy(()=>import('./ReclassifyPhrase'))
const ReviewDeck=lazy(()=>import('./ReviewDeck'))
import {japanDay} from './reviewQueue'
import {clearSession,browserCheckpointStorage} from './practiceSessionStorage'
import {sendSignupSource} from './signupSource.ts'

function localLibrary(){try{return {phrases:readPhrases(localStorage),error:''}}catch{return {phrases:[] as StoredPhrase[],error:'このブラウザの保存データを読み込めません。元のデータは変更していません。'}}}
export default function App(){
 useUiLanguage();
 const [user,setUser]=useState<string|null>(null),[authReady,setAuthReady]=useState(!authConfigured),[loading,setLoading]=useState(authConfigured)
 const [access,setAccess]=useState<'checking'|'allowed'|'denied'|'error'>(authConfigured?'checking':'allowed')
 const [legacy]=useState(localLibrary),[library,setLibrary]=useState(()=>legacy),[usage,setUsage]=useState<cloud.Usage|null>(null)
 const [screen,setScreen]=useState<'review'|'add'|'practice'|'edit'|'library'|'review-done'|'detail'|'classify'|'privacy'>('review'),[selectedId,setSelectedId]=useState<string|null>(null),[practicePhrase,setPracticePhrase]=useState<StoredPhrase>()
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[migrated,setMigrated]=useState(false)
 const [scheduled,setScheduled]=useState(false)
 const [reviewVersion,setReviewVersion]=useState(0)
 const [learningVersion,setLearningVersion]=useState(0)
 const actor=useRef(user)
 const revision=useRef(0),refreshing=useRef<string|null>(null)
 const [snapshotReady,setSnapshotReady]=useState(!authConfigured)
 useEffect(()=>{if(user&&actor.current===user&&access==='allowed'&&snapshotReady)cacheLibrary(localStorage,user,library.phrases,usage)},[user,library,usage,access,snapshotReady])
 const [clock,setClock]=useState(()=>Date.now())
 useEffect(()=>{actor.current=user},[user])
 useEffect(()=>{
  if(!supabase)return
  return watchSession(supabase.auth,id=>{
   if(actor.current&&actor.current!==id){clearSession(browserCheckpointStorage,actor.current);clearLibraryCache(localStorage,actor.current)}
   const cached=id?cachedLibrary(localStorage,id):null;setSnapshotReady(Boolean(cached));revision.current++
   actor.current=id;setUser(id);setAccess(id?'checking':'allowed');setLibrary({phrases:cached?.phrases??[],error:''});setScreen('review');setSelectedId(null);setUsage(null);setLoading(Boolean(id));setAuthReady(true);setMigrated(false);setPracticePhrase(undefined);setMessage('')
  },()=>setMessage('ログイン状態を確認できませんでした。もう一度ログインしてください。'))
 },[])
 const refresh=useCallback(async()=>{
  if(!authConfigured){setLibrary(localLibrary());setClock(Date.now());return}
  if(!user||refreshing.current===user)return
  const owner=user,version=revision.current;refreshing.current=owner;setLoading(true);setClock(Date.now())
  try{
   const result=await cloud.bootstrap(owner);if(actor.current!==owner)return
   if(!result.access.allowed){setAccess('denied');setSnapshotReady(false);clearLibraryCache(localStorage,owner);setLibrary({phrases:[],error:''});setUsage(null);setMessage('');return}
   setAccess('allowed');setSnapshotReady(true)
   void sendSignupSource(localStorage,value=>cloud.sendSignupSource(owner,value))
   if(revision.current===version)setLibrary({phrases:result.cards,error:''})
   setUsage(result.usage)
  }catch(cause){if(actor.current===owner){if(cause instanceof cloud.CloudError&&[401,403].includes(cause.status)){clearLibraryCache(localStorage,owner);setSnapshotReady(false);setLibrary({phrases:[],error:''})}setAccess(cause instanceof cloud.CloudError&&cause.status===403?'denied':'error');setUsage(null);setMessage('最新データを取得できませんでした。接続を確認して再試行してください。前回のカードは表示できます。')}}
  finally{if(refreshing.current===owner)refreshing.current=null;if(actor.current===owner)setLoading(false)}
 },[user])
 useEffect(()=>{void Promise.resolve().then(refresh)},[refresh])
 useEffect(()=>{const tick=()=>setClock(Date.now());const timer=window.setInterval(tick,30000);window.addEventListener('focus',tick);return()=>{clearInterval(timer);window.removeEventListener('focus',tick)}},[])
 useEffect(()=>{
  function sync(event:StorageEvent){if(!authConfigured&&(event.key===PHRASE_STORAGE_KEY||event.key===null))setLibrary(localLibrary())}
  function usageChanged(){if(user)void cloud.getUsage().then(next=>{if(actor.current===user)setUsage(next)}).catch(()=>{})}
  window.addEventListener('storage',sync);window.addEventListener('usage-changed',usageChanged)
  return()=>{window.removeEventListener('storage',sync);window.removeEventListener('usage-changed',usageChanged)}
 },[user])
 const phrases=library.phrases,selected=phrases.find(phrase=>phrase.id===selectedId)??phrases[0]
 const sessionOwner=user??'local'
 const aiAllowed=Boolean(access==='allowed'&&user&&usage&&usage.used<usage.limit)
 const pendingMaterials=library.phrases.some(c=>c.materialStatus==='pending'||c.materialStatus==='processing')
 useEffect(()=>{
  if(!user||access!=='allowed'||!pendingMaterials)return
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},3000)
  const visible=()=>{if(document.visibilityState==='visible')void refresh()}
  window.addEventListener('focus',visible);document.addEventListener('visibilitychange',visible)
  return()=>{clearInterval(timer);window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible)}
 },[user,access,pendingMaterials,refresh])
 async function enqueueCard(input:GenerationInput){
  const owner=user;if(!owner)throw new Error('ログインしてください。')
  const duplicate=duplicateAiCard(phrases,input)
  if(duplicate)return duplicate
  // One stable save UUID per registration survives a lost response and retry.
  const card=await cloud.saveQueuedCard(input,input.generationId,owner)
  if(actor.current!==owner)throw new Error('ログイン状態が変わりました。')
  revision.current++;setLibrary(previous=>({phrases:[card,...previous.phrases.filter(c=>c.id!==card.id)],error:''}));setSelectedId(card.id)
  void cloud.getUsage().then(u=>{if(actor.current===owner)setUsage(u)}).catch(()=>{})
  return card
 }
 async function retryCard(id:string){
  const owner=user;if(!owner)throw new Error('ログインしてください。')
  const card=await cloud.retryMaterials(id,owner)
  if(actor.current!==owner)return
  revision.current++;setLibrary(previous=>({phrases:previous.phrases.map(c=>c.id===id?card:c),error:''}))
 }
 async function store(draft:PhraseDraft,saveId?:string){
  const owner=user,stored=authConfigured?await cloud.createCard(draft,saveId,{owner:owner??undefined}):savePhrase(localStorage,draft,saveId)
  if(authConfigured&&actor.current!==owner)throw new Error('Session changed')
  revision.current++;setSnapshotReady(true)
  setLibrary(previous=>({phrases:[stored,...previous.phrases.filter(item=>item.id!==stored.id)],error:''}));setSelectedId(stored.id)
  return stored
 }
 function practice(phrase:StoredPhrase,changesSchedule=true){setScheduled(changesSchedule);setPracticePhrase(phrases.find(card=>card.id===phrase.id)??phrase);setScreen('practice');setMessage('')}
 async function updateMaterials(id:string,materials:PhraseSuggestion){
  const owner=user
  let updated:StoredPhrase
  if(authConfigured){const original=phrases.find(item=>item.id===id);if(!original)throw new Error();materials=retainInsight(materials,original.materials?.expressionInsight);updated=await cloud.editCard(id,{...original,materials,explanation:materials.explanation},{owner:owner??undefined})}
  else updated=updatePhraseMaterials(localStorage,id,materials)
  if(authConfigured&&actor.current!==owner)throw new Error('Session changed')
  revision.current++;setLibrary(previous=>({phrases:previous.phrases.map(item=>item.id===id?updated:item),error:''}));setPracticePhrase(updated);return updated
 }
 async function persistCloudAttempts(card:StoredPhrase,attempts:SavedAttempt[],complete:boolean,schedule:boolean){
  const owner=user;await cloud.saveAttempts(card.id,attempts,complete,schedule)
  if(actor.current!==owner)return
  if(complete)setLearningVersion(value=>value+1)
  revision.current++;setLibrary(previous=>({phrases:previous.phrases.map(item=>item.id===card.id?rememberAttempts(item,attempts,complete,schedule):item),error:''}))
 }
 async function persistAttempts(attempts:SavedAttempt[],complete:boolean){
  if(!practicePhrase)return
  if(authConfigured)await persistCloudAttempts(practicePhrase,attempts,complete,scheduled)
  else{saveLocalAttempts(localStorage,practicePhrase.id,attempts,complete,scheduled);setLibrary(localLibrary())}
 }
 const loadHistory=useCallback(async(offset:number):Promise<SavedAttempt[]>=>{
  if(!selectedId)return []
  if(authConfigured)return cloud.listAttempts(selectedId,offset)
  return [...(readPhrases(localStorage).find(card=>card.id===selectedId)?.attempts??[])].sort((a,b)=>b.practiced_at.localeCompare(a.practiced_at)).slice(offset,offset+50)
 },[selectedId])
 async function edit(draft:PhraseDraft){
  if(!selected)throw new Error()
  const owner=user,updated=authConfigured?await cloud.editCard(selected.id,draft,{owner:user??undefined}):editManualPhrase(localStorage,selected.id,draft)
  if(authConfigured&&actor.current!==owner)throw new Error('Session changed')
  revision.current++;setLibrary(previous=>({phrases:previous.phrases.map(item=>item.id===updated.id?updated:item),error:''}));return updated
 }
 async function remove(card:StoredPhrase){
  const owner=user
  if(authConfigured)await cloud.deleteCard(card.id,{owner:user??undefined});else deletePhrase(localStorage,card.id)
  if(authConfigured&&actor.current!==owner)throw new Error('Session changed')
  revision.current++;setLibrary(previous=>({phrases:previous.phrases.filter(item=>item.id!==card.id),error:''}));setSelectedId(null)
 }
 async function migrate(){
  if(!user||busy)return;setBusy(true);setMessage('')
  try{
   for(const phrase of legacy.phrases){
    const valid=Boolean(phrase.materials&&phrase.english===phrase.materials.english&&hasValidLearningReferences(phrase.materials)&&[3,4,5].includes(phrase.materials.variations?.length??0))
    await cloud.createCard({...phrase,source:valid?(phrase.source??'ai'):'manual',materials:valid?phrase.materials:null,explanation:valid?phrase.explanation:''},phrase.id)
   }
   setMigrated(true);await refresh();setMessage('移行しました。元のブラウザ保存データは残しています。')
  }catch{setMessage('移行を完了できませんでした。元データは残っています。再試行しても同じカードは重複しません。')}
  finally{setBusy(false)}
 }
 async function logout(){
  if(!supabase||busy)return false
  setBusy(true);setMessage('')
  try{const {error}=await supabase.auth.signOut();if(error)throw new Error();return true}
  catch{setMessage('ログアウトできませんでした。接続を確認して、もう一度お試しください。');return false}
  finally{setBusy(false)}
 }
 function home(){setScreen('review');setPracticePhrase(undefined);setReviewVersion(value=>value+1);void refresh()}
 useKeyboardViewport()
 const scrollable=screen==='library'
 useEffect(()=>{document.body.classList.toggle('paged-body',!scrollable);return()=>document.body.classList.remove('paged-body')},[scrollable])
 const content=<>
 {user&&snapshotReady&&loading&&<p className="form-note" role="status">{t("前回のカードを表示中 · 最新データを確認しています…")}</p>}
 {user&&snapshotReady&&access==='error'&&<button className="text-button" onClick={()=>{void refresh()}}>{t("最新データの取得を再試行")}</button>}
 <Suspense fallback={<p className="form-note" role="status">{t("画面を準備しています…")}</p>}>{screen==='privacy'?<PrivacyNotice signedIn={Boolean(user)} onBack={()=>{void home()}}/>:!authReady?<p className="form-note">{t("ログイン状態を確認中…")}</p>:authConfigured&&!user?<AuthScreen/>:(!snapshotReady&&(loading||access==='checking'))?<p className="form-note">{t("復習カードを読み込み中…")}</p>:user&&access==='denied'?<AccessDenied busy={busy} onRetry={()=>{void refresh()}} onLogout={()=>{void logout()}}/>:user&&access==='error'&&!snapshotReady?<section><h1 className="small-heading">{t("接続を確認してください")}</h1><div className="actions"><button className="button button-primary" onClick={()=>{void refresh()}}>{t("再試行")}</button><button className="button button-secondary" onClick={()=>{void logout()}}>{t("ログアウト")}</button></div></section>:screen==='review'||screen==='review-done'?library.error?<p className="form-error" role="alert">{t(library.error)}</p>:<ReviewDeck key={`${sessionOwner}:${japanDay(clock)}:${reviewVersion}`} cards={phrases} owner={sessionOwner} onRefresh={refresh} onAdd={()=>setScreen('add')} onSample={!authConfigured||access==='allowed'?async()=>{await store(samplePhrase,SAMPLE_PHRASE_ID);home()}:undefined} onPhrases={()=>setScreen('library')} onAttempts={async(card,attempts,complete)=>{if(authConfigured)await persistCloudAttempts(card,attempts,complete,true);else{saveLocalAttempts(localStorage,card.id,attempts,complete,true);setLibrary(localLibrary())}}} onMaterialsUpdated={updateMaterials} aiAllowed={aiAllowed}/>:screen==='library'?<>
 <MyPhrases scope={user??'local'} cards={phrases} onHome={()=>{void home()}} onPractice={card=>practice(card,false)} onEdit={card=>{setSelectedId(card.id);setScreen('edit')}} onDelete={remove} onDetail={card=>phraseTransition(card.id,()=>{setSelectedId(card.id);setScreen('detail')})}/>
 <p className="form-note">{t("復習順は、最近の自己評価（まだ／言えた）を参考に調整します。")}</p>
 {usage&&<p className="form-note">{t("今月のAI枠 {used} / {limit}",{used:usage.used,limit:usage.limit})}</p>}
 {user&&!migrated&&legacy.phrases.length>0&&<div className="missing-materials"><p>{t("このブラウザの")}{legacy.phrases.length}{t("枚を現在のアカウントに移行できます。元データは残します。教材不足・不整合のカードは手動カードとして移行します。")}</p><button className="button button-secondary" disabled={busy} onClick={()=>{void migrate()}}>{t("確認してクラウドに移行")}</button></div>}

 </>:screen==='detail'&&selected?<PhraseDetail key={selected.id} card={selected} load={loadHistory} onBack={()=>phraseTransition(selected.id,()=>setScreen('library'),true)} onReclassify={aiAllowed?()=>setScreen('classify'):undefined}/>:screen==='classify'&&selected?<ReclassifyPhrase key={selected.id} card={selected} onSave={materials=>updateMaterials(selected.id,materials)} onDone={()=>setScreen('detail')}/>:screen==='add'?<><PhraseRegistration onQueue={user&&access==='allowed'?enqueueCard:undefined} onSave={store} onPractice={card=>practice(card,false)} onHome={()=>{void home()}} aiAllowed={aiAllowed} usage={usage} manualDefault={!aiAllowed}/></>:screen==='edit'&&selected?<ManualCardForm initial={selected} onSave={edit} onPractice={card=>practice(card,false)} onHome={()=>{void home()}}/>:<><p className="form-note">{scheduled?t("初回の復習"):t("個別練習 · 復習予定は変更しません")}</p><PracticeSession key={practicePhrase?.id} phrase={practicePhrase} sessionOwner={sessionOwner} sessionKind="individual" scheduledSession={scheduled} onMaterialsUpdated={updateMaterials} onAttempts={persistAttempts} aiAllowed={aiAllowed} onHome={()=>{void home()}}/></>}
 </Suspense>
 {message&&<p className="form-note" role="status">{t(message)}</p>}
 </>
 return <><AiConsentHost owner={sessionOwner}/><div className={`app ${scrollable?'scrollable-app':'paged-app'}`}><header className="header"><a className="brand" href="#" onClick={event=>{event.preventDefault();void home()}}>SpeakRecall</a><div className="header-actions">{authReady&&(!authConfigured||(user&&access==='allowed'))&&<StreakStatus key={`streak:${user??'local'}`} owner={user} cards={phrases} version={learningVersion} now={clock}/>}{user&&access==='allowed'&&<ServerGenerationStatus cards={phrases} onRetry={retryCard}/>} {authReady&&<AccountMenu key={`account:${user??'local'}`} owner={user} usage={usage} cardCount={phrases.length} busy={busy} onLogout={logout}/>}</div></header><Guide tab={screen==='add'?'add':screen==='library'?'phrases':screen==='review'||screen==='review-done'?'review':null} usable={authReady&&(!authConfigured||(Boolean(user)&&access==='allowed'))} onGo={tab=>{if(tab==='review')void home();else setScreen(tab==='add'?'add':'library');setMessage('')}}/><main className="main">{scrollable?content:<ScreenFrame key={screen} fit={screen==='add'}>{content}</ScreenFrame>}
 </main>{authReady&&(!authConfigured||user)&&<BottomNav current={screen} onHome={()=>{void home()}} onAdd={()=>{setScreen('add');setMessage('')}} onPhrases={()=>{setScreen('library');setMessage('')}}/>}</div></>
}
