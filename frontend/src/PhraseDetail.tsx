import {phraseTransitionName} from './phraseTransition';
import {uiText as t,useUiLanguage,uiLocale} from "./uiLanguage";
import ExpressionInsight from './InsightDisclosure'
import {savedInsight} from './expressionInsight'
import {useEffect,useRef,useState} from 'react'
import type {SavedAttempt,StoredPhrase} from './phraseStorage'

type Props={card:StoredPhrase;load:(offset:number)=>Promise<SavedAttempt[]>;onBack:()=>void;onReclassify?:()=>void}
export default function PhraseDetail({card,load,onBack,onReclassify}:Props){
 useUiLanguage();
 const [items,setItems]=useState<SavedAttempt[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(''),[hasMore,setHasMore]=useState(false)
 const offset=useRef(0),lifecycle=useRef({active:false}),pending=useRef(false)
 useEffect(()=>{
  const request={active:true};lifecycle.current=request
  offset.current=0;pending.current=true
  void load(0).then(result=>{
   if(!request.active)return
   setItems(result);offset.current=result.length;setHasMore(result.length===50)
  }).catch(()=>{if(request.active)setError('履歴を取得できませんでした。接続を確認して再試行してください。')}).finally(()=>{if(request.active){pending.current=false;setBusy(false)}})
  return()=>{request.active=false}
 },[load])
 async function more(){
  if(pending.current)return
  const request=lifecycle.current;pending.current=true;setBusy(true);setError('')
  try{
   const result=await load(offset.current)
   if(!request.active)return
   offset.current+=result.length
   setItems(previous=>{const ids=new Set(previous.map(item=>item.event_id));return [...previous,...result.filter(item=>!ids.has(item.event_id))]})
   setHasMore(result.length===50)
  }catch{if(request.active)setError('履歴を取得できませんでした。表示済みの履歴は保持しています。')}
  finally{if(request.active){pending.current=false;setBusy(false)}}
 }
 return <section><button className="back-button" onClick={onBack}>← My Phrases</button><h1 tabIndex={-1} className="small-heading">Phrase details</h1><div className="phrase-source"><p style={{viewTransitionName:phraseTransitionName(card.id)}}>{card.japanese}</p><p lang="en">{card.english}</p>{card.context&&<p>{card.context}</p>}{card.materials&&<><h2>{t("表現のポイント")}</h2><p>{card.explanation}</p><h2>{t("学習する構文")}</h2><p>{card.materials.target_structure}</p></>}</div><ExpressionInsight value={savedInsight(card.materials?.expressionInsight,card.english)}/>{onReclassify&&<button className="text-button" onClick={onReclassify}>{t("学び方を変更・教材を再生成")}</button>}<h2>{t("次回の復習")}</h2><p className="form-note">{card.hasReviewed===false?t("初回の練習待ち"):card.nextReviewAt&&Number.isFinite(Date.parse(card.nextReviewAt))?new Date(card.nextReviewAt).toLocaleDateString(uiLocale(),{timeZone:'Asia/Tokyo'}):t("次の復習対象です")}{t("（日本時間）")}</p><h2>Practice history</h2><p className="form-note">{t("声に出す練習 · 音声・解答文は記録していません。AI採点は未実施です。")}</p>
 {items.map(item=><article className="phrase-source library-card" key={item.event_id}><p>{new Date(item.practiced_at).toLocaleString(uiLocale(),{timeZone:'Asia/Tokyo'})}{t("（日本時間）")}</p><p>{item.prompt}</p><p lang="en">{item.reference}</p><p>{item.is_recalled===true?t("言えた"):item.is_recalled===false?t("まだ"):item.self_rating.toUpperCase()} · {item.input_mode}</p></article>)}
 {busy&&<p role="status">{t("履歴を読み込み中…")}</p>}{error&&<p role="alert" className="form-error">{t(error)}</p>}{!busy&&!error&&!items.length&&<p className="form-note">{t("保存された練習履歴はありません。")}</p>}
 {(hasMore||error)&&<button className="button button-secondary load-more" disabled={busy} onClick={()=>{void more()}}>{busy?t("読み込み中…"):error?t("履歴の取得を再試行"):t("履歴をさらに読み込む")}</button>}
 </section>
}
