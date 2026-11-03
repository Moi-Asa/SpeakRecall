type Props={current:string;onHome:()=>void;onPhrases:()=>void;onLogout?:()=>void;onPrivacy?:()=>void}
export default function BottomNav({current,onHome,onPhrases,onLogout,onPrivacy}:Props){
 return <nav className="bottom-nav" aria-label="メインナビゲーション"><div className="bottom-nav-inner">
  <button aria-current={current==='home'?'page':undefined} onClick={onHome}>Home</button>
  <button aria-current={['library','detail','edit','classify'].includes(current)?'page':undefined} onClick={onPhrases}>My Phrases</button>
  {onPrivacy&&<button aria-current={current==='privacy'?'page':undefined} onClick={onPrivacy}>Privacy</button>}
  {onLogout&&<button onClick={onLogout}>Log out</button>}
 </div></nav>
}
