import {useEffect,useState} from 'react'
import type {StoredPhrase} from './phraseStorage'

type Props={cards:StoredPhrase[];onHome:()=>void;onPractice:(card:StoredPhrase)=>void;onEdit:(card:StoredPhrase)=>void;onDelete:(card:StoredPhrase)=>Promise<void>;onDetail?:(card:StoredPhrase)=>void}
const PAGE_SIZE=50
export default function MyPhrases({cards,onHome,onPractice,onEdit,onDelete,onDetail}:Props){
 const [query,setQuery]=useState(''),[page,setPage]=useState(0),[confirm,setConfirm]=useState<string|null>(null),[menu,setMenu]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{
  const outside=(event:PointerEvent)=>{if(event.target instanceof Element&&!event.target.closest('[data-phrase-menu]'))setMenu(null)}
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenu(null)}
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape)
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[])
 const matches=cards.filter(card=>`${card.japanese} ${card.english} ${card.context}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
 const currentPage=Math.min(page,Math.max(0,Math.ceil(matches.length/PAGE_SIZE)-1))
 async function remove(card:StoredPhrase){setBusy(true);setError('');try{await onDelete(card);setConfirm(null);setMenu(null)}catch{setError('削除できませんでした。再試行してください。')}finally{setBusy(false)}}
 function changePage(next:number){setPage(next);setMenu(null);setConfirm(null)}
 return <section className="phrase-library">
  <button className="back-button" onClick={onHome}>← Review</button><h1>My Phrases</h1>
  <div className="field"><label htmlFor="phrase-search">Search phrases</label><input id="phrase-search" type="search" value={query} onChange={e=>{setQuery(e.target.value);changePage(0)}}/></div>
  <p className="form-note library-summary">{matches.length} phrases · 個別練習では復習予定は変わりません。</p>
  {matches.length>0?<table className="phrase-table"><thead><tr><th scope="col">日本語</th><th scope="col">English</th><th scope="col"><span className="library-sr-only">操作</span></th></tr></thead><tbody>
   {matches.slice(currentPage*PAGE_SIZE,(currentPage+1)*PAGE_SIZE).map(card=><tr key={card.id}>
    <td title={card.japanese}>{card.japanese}</td><td lang="en" title={card.english}>{card.english}</td>
    <td className="phrase-menu-cell" data-phrase-menu>
     <button className="phrase-menu-toggle" aria-label={`${card.japanese}の操作`} aria-expanded={menu===card.id} onClick={()=>{setMenu(menu===card.id?null:card.id);setConfirm(null)}}>…</button>
     {menu===card.id&&<div className="phrase-row-menu" role="group" aria-label="フレーズの操作">
      {confirm===card.id?<><p>このカードと履歴を削除しますか？</p><button disabled={busy} onClick={()=>{void remove(card)}}>{busy?'削除中…':'削除する'}</button><button disabled={busy} onClick={()=>setConfirm(null)}>キャンセル</button></>:<>
       {onDetail&&<button onClick={()=>{setMenu(null);onDetail(card)}}>詳細・履歴</button>}
       <button onClick={()=>{setMenu(null);onPractice(card)}}>練習する</button>
       <button onClick={()=>{setMenu(null);onEdit(card)}}>編集する</button>
       <button onClick={()=>setConfirm(card.id)}>削除する</button>
      </>}
     </div>}
    </td>
   </tr>)}
  </tbody></table>:<p className="form-note">フレーズが見つかりません。</p>}
  {matches.length>PAGE_SIZE&&<div className="card-actions"><button className="text-button" disabled={currentPage===0} onClick={()=>changePage(currentPage-1)}>Previous</button><span>{currentPage+1} / {Math.ceil(matches.length/PAGE_SIZE)}</span><button className="text-button" disabled={(currentPage+1)*PAGE_SIZE>=matches.length} onClick={()=>changePage(currentPage+1)}>Next</button></div>}
  {error&&<p role="alert" className="form-error">{error}</p>}
 </section>
}
