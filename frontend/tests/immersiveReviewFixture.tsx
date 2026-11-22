import {useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import PracticeSession from '../src/PracticeSession';
import ScreenFrame from '../src/ScreenFrame';
import {demoCards} from '../../mobile/src/lib/demo';
import '../src/index.css';
import '../src/App.css';

const cards=demoCards().sort((a,b)=>Number(!!b.materials)-Number(!!a.materials));
window.fetch=async()=>{throw Error('ASA-88 fixture forbids network access')};
export function Fixture(){
 const [index,setIndex]=useState(0),[saved,setSaved]=useState<string[]>([]),[requests,setRequests]=useState(0),failed=useRef(false);
 return <div className="app paged-app"><header className="header"><strong>SpeakRecall</strong><p className="form-note">ASA-88 · 合成データ・通信なし</p><p role="status" className="form-note">保存 {saved.length}件 · 送信 {requests}回 · {saved.join(', ')}</p></header><main className="main"><ScreenFrame><p className="form-note review-progress">{cards.length-index} phrases left</p>{index<cards.length?<PracticeSession key={cards[index].id} compact phrase={cards[index]} scheduledSession aiAllowed={false} onHome={()=>{}} onAttempts={async records=>{
  setRequests(value=>value+1);
  if(new URLSearchParams(location.search).has('fail')&&!failed.current){failed.current=true;throw Error('simulated failure')}
  setSaved(records.map(record=>String(record.is_recalled)));
 }} onComplete={()=>setIndex(value=>value+1)}/>:<h1>復習完了</h1>}</ScreenFrame></main></div>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
