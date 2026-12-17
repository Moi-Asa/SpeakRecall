import ContextHint from './ContextHint';
import {phraseTitle,filterPhrases,filterKind,phraseFilters,phraseFilterLabels,kindFilters,kindFilterLabels,type KindFilter,type PhraseFilter} from '../../shared/phraseLibrary';
import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useEffect,useRef,useState} from 'react'
import {masteryOf} from './mastery'
import RowActions from './RowActions'
import SwipePhraseRow from './SwipePhraseRow'
import {useDeletionQueue} from './useDeletionQueue'
import type {StoredPhrase} from './phraseStorage'

type Props={scope?:string;cards:StoredPhrase[];onHome:()=>void;onPractice:(card:StoredPhrase)=>void;onEdit:(card:StoredPhrase)=>void;onDelete:(card:StoredPhrase)=>Promise<void>;onDetail?:(card:StoredPhrase)=>void}
const PAGE_SIZE=50
export default function MyPhrases({scope='local',cards,onHome,onPractice,onEdit,onDelete,onDetail}:Props){
 useUiLanguage();
 const [showSearch,setShowSearch]=useState(false),[showFilters,setShowFilters]=useState(false),[filter,setFilter]=useState<PhraseFilter>('all'),[kind,setKind]=useState<KindFilter>('all');
 const [query,setQuery]=useState(''),[visible,setVisible]=useState(PAGE_SIZE),[confirm,setConfirm]=useState<string|null>(null),[menu,setMenu]=useState<string|null>(null),[revealed,setRevealed]=useState<string|null>(null)
 const deletion=useDeletionQueue(scope,onDelete),interaction=useRef({hover:false,focus:false});
 useEffect(()=>{if(!deletion.state.entries.length)interaction.current={hover:false,focus:false}},[deletion.state.entries.length]);
 useEffect(()=>{const hide=()=>{if(document.hidden)deletion.queue.cancelPending()};document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide)},[deletion.queue]);
 const matches=filterKind(filterPhrases(cards,query,filter),kind)
 const count=matches.filter(card=>!deletion.hidden.has(card.id)).length;
 function remove(card:StoredPhrase){setConfirm(null);setMenu(null);setRevealed(null);deletion.queue.stage(card)}
 function pause(kind:'hover'|'focus',value:boolean){interaction.current[kind]=value;if(interaction.current.hover||interaction.current.focus)deletion.queue.pause();else deletion.queue.resume()}
 function resetSearch(){setVisible(PAGE_SIZE);setMenu(null);setConfirm(null)}
 return <section className="phrase-library">
  <button className="back-button" onClick={onHome}>← {t("復習")}</button><div className="library-heading"><h1>{t("フレーズ一覧")}</h1>
  <div className="library-tools">{(filter!=='all'||kind!=='all')&&<span>{[kind!=='all'?t(kindFilterLabels[kind]):'',filter!=='all'?t(phraseFilterLabels[filter]):''].filter(Boolean).join(' · ')}</span>}<button className="tool-button" aria-label={t(showSearch?'検索を閉じる':'検索')} aria-expanded={showSearch} onClick={()=>{setShowSearch(value=>!value);if(showSearch)setQuery('');resetSearch()}}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></button><button className={`tool-button ${filter!=='all'?'is-on':''}`} aria-label={t(showFilters?'絞り込みを閉じる':'絞り込み')} aria-expanded={showFilters} onClick={()=>setShowFilters(value=>!value)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg></button></div></div>
  {showFilters&&<div className="library-filters" role="group" aria-label={t('種類')}>{kindFilters.map(value=><button key={value} aria-pressed={kind===value} onClick={()=>{setKind(value);resetSearch()}}>{value==='all'?t('単語とフレーズ'):t(kindFilterLabels[value])}</button>)}</div>}
  {showFilters&&<div className="library-filters" role="group" aria-label={t('絞り込み')}>{phraseFilters.map(value=><button key={value} aria-pressed={filter===value} onClick={()=>{setFilter(value);resetSearch()}}>{t(phraseFilterLabels[value])}</button>)}</div>}
  {showSearch&&<div className="field"><label htmlFor="phrase-search">{t("フレーズを検索")}</label><input id="phrase-search" type="search" value={query} onChange={e=>{setQuery(e.target.value);resetSearch()}}/></div>}
  <p className="form-note library-summary">{t("{count}件 · 個別練習では復習予定は変わりません。",{count})}</p>
  <ContextHint id="swipe" enabled={count>0}/>
  {matches.length>0?<table className="phrase-table"><thead><tr><th scope="col">{t("日本語")}</th><th scope="col">{t("英語")}</th><th scope="col"><span className="library-sr-only">{t("操作")}</span></th></tr></thead><tbody>
   {matches.slice(0,visible+deletion.hidden.size).map(card=><SwipePhraseRow key={card.id} level={masteryOf(card).level} levelLabel={t(phraseFilterLabels[masteryOf(card).level])} phraseId={card.id} japanese={phraseTitle(card)} english={card.english} onDetail={onDetail?()=>onDetail(card):undefined} open={revealed===card.id} pending={deletion.hidden.has(card.id)} onOpen={value=>setRevealed(value?card.id:null)} onDelete={()=>remove(card)} onDeleteKey={()=>{setMenu(card.id);setConfirm(card.id)}}>
     <RowActions label={t('{phrase}の操作',{phrase:card.japanese})} open={menu===card.id} contentKey={confirm===card.id?'confirm':'actions'} onOpenChange={open=>{setMenu(open?card.id:null);setConfirm(null)}}>
      {confirm===card.id?<><p>{t("このカードと履歴を削除しますか？")}</p><button onClick={()=>remove(card)}>{t("削除する")}</button><button onClick={()=>setConfirm(null)}>{t("キャンセル")}</button></>:<>
       {onDetail&&<button onClick={()=>{setMenu(null);onDetail(card)}}>{t("詳細・履歴")}</button>}
       <button onClick={()=>{setMenu(null);onPractice(card)}}>{t("練習する")}</button>
       <button onClick={()=>{setMenu(null);onEdit(card)}}>{t("編集する")}</button>
       <button onClick={()=>setConfirm(card.id)}>{t("削除する")}</button>
      </>}
     </RowActions>
   </SwipePhraseRow>)}
  </tbody></table>:<p className="form-note">{t("フレーズが見つかりません。")}</p>}
  {matches.length>visible&&<button className="button button-secondary load-more" onClick={()=>setVisible(count=>count+PAGE_SIZE)}>{t("さらに")}{Math.min(PAGE_SIZE,matches.length-visible)}{t("件表示")}</button>}
  {deletion.state.error&&<p role="alert" className="form-error">{t('削除できませんでした。元の位置に戻しました。')}</p>}
  {deletion.state.entries.length>0&&<div className="phrase-undo" onMouseEnter={()=>pause('hover',true)} onMouseLeave={()=>pause('hover',false)} onFocus={()=>pause('focus',true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))pause('focus',false)}}>
   <span role="status">{deletion.undoCount?t('削除しました。元に戻せます。'):t('削除中…')}</span>
   {deletion.undoCount>0&&<button onClick={()=>deletion.queue.undoAll()}>{t('元に戻す')}</button>}
  </div>}
 </section>
}
