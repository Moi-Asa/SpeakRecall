import {createRoot} from 'react-dom/client';
import LanguagePicker from '../src/LanguagePicker';
import ManualCardForm from '../src/ManualCardForm';
import SpeakingAnswer from '../src/SpeakingAnswer';
import {useState} from 'react';
import '../src/index.css';
import '../src/App.css';
export default function Fixture(){
 const [revealed,setRevealed]=useState(false);
 return <main style={{padding:20,maxWidth:500,margin:'auto'}}><LanguagePicker/>
  <ManualCardForm onHome={()=>{}} onPractice={()=>{}} onSave={async()=>{throw Error('Fixture does not save data')}}/>
  <p lang="ja">結局行かなかった</p><SpeakingAnswer revealed={revealed} reference="I ended up not going." onReveal={()=>setRevealed(true)} onRate={()=>{}}/>
 </main>
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
