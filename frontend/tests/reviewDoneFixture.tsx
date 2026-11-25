import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import ReviewDeck from '../src/ReviewDeck'
import BottomNav from '../src/BottomNav'
import {savePhrase,readPhrases,saveLocalAttempts} from '../src/phraseStorage'
import {samplePhrase,SAMPLE_PHRASE_ID} from '../../shared/samplePhrase'
import '../src/index.css'
import '../src/App.css'
const m=new Map<string,string>(),storage={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}}
// ?empty starts with no cards and offers the ready-made sample.
if(location.search!=='?empty')savePhrase(storage,{japanese:'もう一度お願いします',english:'Could you say that again?',context:'',source:'manual',materials:null,explanation:''})
// ?refuse adds a card whose history can never be saved, ?offline one that fails for now.
const refused=location.search==='?refuse'?{status:422,code:'invalid_question'}:location.search==='?offline'?new TypeError('offline'):null
const blocked=refused?savePhrase(storage,{japanese:'保存できないカード',english:'It can not be saved.',context:'',source:'manual',materials:null,explanation:''}).id:''
window.fetch=async()=>{throw Error('Unexpected network request')}
/** Finish the only card to see the burst; the phrase-list button reopens it without paper. */
function Fixture(){
 const [cards,setCards]=useState(()=>readPhrases(storage)),[deck,setDeck]=useState(0)
 return <div className="app"><main className="main"><ReviewDeck key={deck} cards={cards} owner="fixture" aiAllowed={false} onAdd={()=>{}} onSample={async()=>{savePhrase(storage,samplePhrase,SAMPLE_PHRASE_ID);setCards(readPhrases(storage));setDeck(value=>value+1)}} onPhrases={()=>setDeck(value=>value+1)} onMaterialsUpdated={async()=>cards[0]} onRefresh={async()=>setCards(readPhrases(storage))} onAttempts={async(card,attempts,complete)=>{if(card.id===blocked)throw refused;saveLocalAttempts(storage,card.id,attempts,complete,true);setCards(readPhrases(storage))}}/></main><BottomNav current="review" onHome={()=>{}} onPhrases={()=>{}}/></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)