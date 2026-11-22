import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useEffect,useRef,useState} from 'react'
import RowActions from './RowActions'
import SwipePhraseRow from './SwipePhraseRow'
import {useDeletionQueue} from './useDeletionQueue'
import type {StoredPhrase} from './phraseStorage'

type Props={scope?:string;cards:StoredPhrase[];onHome:()=>void;onPractice:(card:StoredPhrase)=>void;onEdit:(card:StoredPhrase)=>void;onDelete:(card:StoredPhrase)=>Promise<void>;onDetail?:(card:StoredPhrase)=>void}
const PAGE_SIZE=50
export default function MyPhrases({scope='local',cards,onHome,onPractice,onEdit,onDelete,onDetail}:Props){
 useUiLanguage();
 const [query,setQuery]=useState(''),[visible,setVisible]=useState(PAGE_SIZE),[confirm,setConfirm]=useState<string|null>(null),[menu,setMenu]=useState<string|null>(null),[revealed,setRevealed]=useState<string|null>(null)
 const deletion=useDeletionQueue(scope,onDelete),interaction=useRef({hover:false,focus:false});
 useEffect(()=>{if(!deletion.state.entries.length)interaction.current={hover:false,focus:false}},[deletion.state.entries.length]);
 useEffect(()=>{const hide=()=>{if(document.hidden)deletion.queue.cancelPending()};document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide)},[deletion.queue]);
 const matches=cards.filter(card=>`${card.japanese} ${card.english} ${card.context}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
 const count=matches.filter(card=>!deletion.hidden.has(card.id)).length;
 function remove(card:StoredPhrase){setConfirm(null);setMenu(null);setRevealed(null);deletion.queue.stage(card)}
 function pause(kind:'hover'|'focus',value:boolean){interaction.current[kind]=value;if(interaction.current.hover||interaction.current.focus)deletion.queue.pause();else deletion.queue.resume()}
 function resetSearch(){setVisible(PAGE_SIZE);setMenu(null);setConfirm(null)}
 return <section className="phrase-library">
  <button className="back-button" onClick={onHome}>← Review</button><h1>My Phrases</h1>
  <div className="field"><label htmlFor="phrase-search">Search phrases</label><input id="phrase-search" type="search" value={query} onChange={e=>{setQuery(e.target.value);resetSearch()}}/></div>
  <p className="form-note library-summary">{count} {t("phrases · 個別練習では復習予定は変わりません。")}</p>
  {matches.length>0?<table className="phrase-table"><thead><tr><th scope="col">{t("日本語")}</th><th scope="col">English</th><th scope="col"><span className="library-sr-only">{t("操作")}</span></th></tr></thead><tbody>
   {matches.slice(0,visible+deletion.hidden.size).map(card=><SwipePhraseRow key={card.id} japanese={card.japanese} english={card.english} open={revealed===card.id} pending={deletion.hidden.has(card.id)} onOpen={value=>setRevealed(value?card.id:null)} onDelete={()=>remove(card)} onDeleteKey={()=>{setMenu(card.id);setConfirm(card.id)}}>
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
