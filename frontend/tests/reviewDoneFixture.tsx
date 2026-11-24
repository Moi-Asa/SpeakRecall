import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import ReviewDeck from '../src/ReviewDeck'
import BottomNav from '../src/BottomNav'
import {savePhrase,readPhrases,saveLocalAttempts} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'
const m=new Map<string,string>(),storage={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}}
savePhrase(storage,{japanese:'もう一度お願いします',english:'Could you say that again?',context:'',source:'manual',materials:null,explanation:''})
window.fetch=async()=>{throw Error('Unexpected network request')}
/** Finish the only card to see the burst; the phrase-list button reopens it without paper. */
function Fixture(){
 const [cards,setCards]=useState(()=>readPhrases(storage)),[deck,setDeck]=useState(0)
 return <div className="app"><main className="main"><ReviewDeck key={deck} cards={cards} owner="fixture" aiAllowed={false} onAdd={()=>{}} onPhrases={()=>setDeck(value=>value+1)} onMaterialsUpdated={async()=>cards[0]} onAttempts={async(card,attempts,complete)=>{saveLocalAttempts(storage,card.id,attempts,complete,true);setCards(readPhrases(storage))}}/></main><BottomNav current="review" onHome={()=>{}} onPhrases={()=>{}}/></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)