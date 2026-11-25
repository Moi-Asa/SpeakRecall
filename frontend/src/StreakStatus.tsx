import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useEffect,useMemo,useState} from 'react'
import Disclosure from './Disclosure'
import LoadingLabel from './LoadingLabel'
import {getLearningStats} from './cloudApi'
import {dayBefore,localLearningStats,masteryCounts} from './learningStats'
import type {LearningStats,MasteryCounts} from './learningStats'
import type {StoredPhrase} from './phraseStorage'
import {japanDay} from './reviewQueue'
const levels:{key:keyof MasteryCounts;label:string}[]=[{key:'new',label:'未学習'},{key:'learning',label:'学習中'},{key:'review',label:'復習中'},{key:'mastered',label:'習得済み'}]
type Props={owner:string|null;cards:StoredPhrase[];version:number;now:number}
export default function StreakStatus({owner,cards,version,now}:Props){
 useUiLanguage();
 const [saved,setSaved]=useState<LearningStats|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0)
 const today=japanDay(now)!
 const local=useMemo(()=>owner?null:localLearningStats(cards,new Date(`${today}T12:00:00+09:00`)),[owner,cards,today])
 const counts=useMemo(()=>masteryCounts(cards),[cards]),total=cards.length
 useEffect(()=>{
  if(!owner)return
  const controller=new AbortController()
  void Promise.resolve().then(async()=>{
   if(controller.signal.aborted)return
   setBusy(true);setError('')
   try{const result=await getLearningStats(owner,controller.signal);if(!controller.signal.aborted)setSaved(result)}
   catch{if(!controller.signal.aborted)setError('学習記録を取得できませんでした。接続を確認して再試行してください。')}
   finally{if(!controller.signal.aborted)setBusy(false)}
  })
  return()=>controller.abort()
 },[owner,version,today,reload])
 useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')setReload(value=>value+1)};window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}},[])
 const stats=local??(saved?.today===today?saved:null),active=stats?.today_completed===true
 const days=stats?new Map(stats.days.map(item=>[item.day,item.sessions])):new Map<string,number>()
 const week=Array.from({length:7},(_,index)=>dayBefore(today,6-index))
 return <Disclosure title={`${t('学習記録')}${active?t(" · 今日の学習達成"):''}`} triggerClassName={`streak-toggle ${active?'is-active':''}`} onOpen={()=>{if(owner)setReload(value=>value+1)}} triggerContent={<svg width="25" height="27" viewBox="0 0 24 28" fill={active?'currentColor':'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M13 2c1 5-2 6-2 10-2-1-3-3-3-5-4 4-6 8-5 12 1 5 5 7 9 7 6 0 10-4 9-10-.5-4-3-7-5-9 0 4-1 5-2 6 1-4 0-8-1-11Z"/></svg>}>
 <section className="learning-dashboard">
 {busy&&!stats&&<p className="form-note" role="status"><LoadingLabel busy>{t("記録を確認中…")}</LoadingLabel></p>}
 {error&&<div><p className="form-error" role="alert">{t(error)}</p><button className="text-button" disabled={busy} onClick={()=>setReload(value=>value+1)}>{t("再読み込み")}</button></div>}
 {stats&&<><div className="streak-summary"><div><strong>{stats.current_streak}</strong><span>{t("日連続")}</span></div><p className="form-note">{t("最長")}{stats.longest_streak}{t("日")}<br/>{active?t("今日も達成！"):t("1フレーズ練習すると今日の達成")}</p></div><div className="study-week" aria-label={t("直近7日間の学習")}>{week.map(day=><div key={day} title={t('{day}：{count}回完了',{day,count:days.get(day)??0})}><span>{Number(day.slice(8))}</span><span className={`study-day ${days.has(day)?'is-done':''}`} aria-label={`${day} ${days.has(day)?t("達成"):t("未達成")}`}>{days.has(day)?'✓':'·'}</span></div>)}</div></>}
 <h3>{t("習熟度")} <span>{t("{count}件",{count:total})}</span></h3><div className="mastery-chart" role="img" aria-label={levels.map(level=>`${t(level.label)} ${counts[level.key]}`).join('、')}>{total?levels.map(level=>counts[level.key]>0&&<span key={level.key} className={`mastery-${level.key}`} style={{width:`${counts[level.key]/total*100}%`}}/>):<span className="mastery-empty"/>}</div><div className="mastery-legend">{levels.map(level=><div key={level.key}><span><i className={`mastery-${level.key}`} aria-hidden="true"/>{t(level.label)}</span><strong>{counts[level.key]}</strong></div>)}</div>
 {stats&&<p className="form-note study-total">{t("学習")}{stats.active_days}{t("日 · 完了")}{stats.total_sessions}{t("回")}</p>}<p className="form-note study-rule">{t("日本時間で集計。正解・不正解に関係なく、1フレーズの練習完了で達成。")}</p>
 </section></Disclosure>
}
