type Props={current:string;onHome:()=>void;onPhrases:()=>void;onAdd?:()=>void;onLogout?:()=>void;onPrivacy?:()=>void}
export default function BottomNav({current,onHome,onPhrases,onAdd}:Props){
 return <nav className="bottom-nav" aria-label="メインナビゲーション"><div className="bottom-nav-inner">
  <button aria-current={['home','review','review-done'].includes(current)?'page':undefined} onClick={onHome}>Review</button>
  <button aria-current={current==='add'?'page':undefined} onClick={onAdd??onHome}>＋ Add Phrase</button>
  <button aria-current={['library','detail','edit','classify','practice'].includes(current)?'page':undefined} onClick={onPhrases}>Phrases</button>
 </div></nav>
}
