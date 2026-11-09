import {useState} from 'react'
import RowActions from './RowActions'
import type {StoredPhrase} from './phraseStorage'

type Props={cards:StoredPhrase[];onHome:()=>void;onPractice:(card:StoredPhrase)=>void;onEdit:(card:StoredPhrase)=>void;onDelete:(card:StoredPhrase)=>Promise<void>;onDetail?:(card:StoredPhrase)=>void}
const PAGE_SIZE=50
export default function MyPhrases({cards,onHome,onPractice,onEdit,onDelete,onDetail}:Props){
 const [query,setQuery]=useState(''),[visible,setVisible]=useState(PAGE_SIZE),[confirm,setConfirm]=useState<string|null>(null),[menu,setMenu]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const matches=cards.filter(card=>`${card.japanese} ${card.english} ${card.context}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
 async function remove(card:StoredPhrase){setBusy(true);setError('');try{await onDelete(card);setConfirm(null);setMenu(null)}catch{setError('削除できませんでした。再試行してください。')}finally{setBusy(false)}}
 function resetSearch(){setVisible(PAGE_SIZE);setMenu(null);setConfirm(null)}
 return <section className="phrase-library">
  <button className="back-button" onClick={onHome}>← Review</button><h1>My Phrases</h1>
  <div className="field"><label htmlFor="phrase-search">Search phrases</label><input id="phrase-search" type="search" value={query} onChange={e=>{setQuery(e.target.value);resetSearch()}}/></div>
  <p className="form-note library-summary">{matches.length} phrases · 個別練習では復習予定は変わりません。</p>
  {matches.length>0?<table className="phrase-table"><thead><tr><th scope="col">日本語</th><th scope="col">English</th><th scope="col"><span className="library-sr-only">操作</span></th></tr></thead><tbody>
   {matches.slice(0,visible).map(card=><tr key={card.id}>
    <td title={card.japanese}>{card.japanese}</td><td lang="en" title={card.english}>{card.english}</td>
    <td className="phrase-menu-cell" data-phrase-menu>
     <RowActions label={`${card.japanese}の操作`} open={menu===card.id} contentKey={confirm===card.id?'confirm':'actions'} onOpenChange={open=>{setMenu(open?card.id:null);setConfirm(null)}}>
      {confirm===card.id?<><p>このカードと履歴を削除しますか？</p><button disabled={busy} onClick={()=>{void remove(card)}}>{busy?'削除中…':'削除する'}</button><button disabled={busy} onClick={()=>setConfirm(null)}>キャンセル</button></>:<>
       {onDetail&&<button onClick={()=>{setMenu(null);onDetail(card)}}>詳細・履歴</button>}
       <button onClick={()=>{setMenu(null);onPractice(card)}}>練習する</button>
       <button onClick={()=>{setMenu(null);onEdit(card)}}>編集する</button>
       <button onClick={()=>setConfirm(card.id)}>削除する</button>
      </>}
     </RowActions>
    </td>
   </tr>)}
  </tbody></table>:<p className="form-note">フレーズが見つかりません。</p>}
  {matches.length>visible&&<button className="button button-secondary load-more" onClick={()=>setVisible(count=>count+PAGE_SIZE)}>さらに{Math.min(PAGE_SIZE,matches.length-visible)}件表示</button>}
  {error&&<p role="alert" className="form-error">{error}</p>}
 </section>
}
