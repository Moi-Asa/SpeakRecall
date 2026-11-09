import {useEffect,useMemo,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {GenerationQueue} from '../src/generationQueue'
import GenerationStatus from '../src/GenerationStatus'
import PhraseRegistration from '../src/PhraseRegistration'
import MyPhrases from '../src/MyPhrases'
import {cacheLibrary,cachedLibrary} from '../src/libraryCache'
import {readPhrases,savePhrase} from '../src/phraseStorage'
import type {StoredPhrase} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'
const owner='performance-fixture-v3-only'
const storage={getItem:(key:string)=>localStorage.getItem(`speakrecall.fixture.${key}`),setItem:(key:string,value:string)=>{localStorage.setItem(`speakrecall.fixture.${key}`,value)}}
if(!readPhrases(storage).length)savePhrase(storage,{japanese:'前回のカード',english:'A cached phrase.',context:'',explanation:'',materials:null,source:'manual'})
cacheLibrary(localStorage,owner,readPhrases(storage),null)
export function Fixture(){
 const [cards,setCards]=useState<StoredPhrase[]>(()=>cachedLibrary(localStorage,owner)!.phrases),[screen,setScreen]=useState('library'),[fresh,setFresh]=useState(false),[receipt,setReceipt]=useState('')
 const queue=useMemo(()=>new GenerationQueue(localStorage,owner,{
  generate:async(j,c,e,signal)=>{await new Promise<void>((resolve,reject)=>{const timer=setTimeout(resolve,8000);signal.addEventListener('abort',()=>{clearTimeout(timer);reject(Error('paused'))},{once:true})});return {english:e,explanation:'モックの教材',target_structure:e,practice_type:'reaction',sentence_practice:{prompt:'伝えましょう',reference:e},conversation_practice:{context:'友達と話す',partner:'Really?',prompt:'答えましょう',reference:e},conversations:[{context:'友達と話す',partner:'Really?',prompt:'答えましょう',reference:e},{context:'同僚と話す',partner:'Is that true?',prompt:'驚きを伝えましょう',reference:e}],variations:[1,2,3,4].map(i=>({prompt:`場面${i}で答えましょう`,reference:e,structure:e}))}},
  save:async(draft,id)=>savePhrase(storage,draft,id)
 }),[])
 useEffect(()=>{queue.start(card=>setCards(previous=>[card,...previous.filter(item=>item.id!==card.id)]));const timer=setTimeout(()=>setFresh(true),8000);return()=>{clearTimeout(timer);queue.stop()}},[queue])
 return <div className="app"><header className="header">SpeakRecall</header><main className="main"><p className="form-note">検証用 · 実API・AIへの通信なし · 読込と生成を8秒遅延</p><p role="status">{fresh?'最新データを取得済み':'前回のカードを表示中 · 最新データを確認しています…'}</p><GenerationStatus queue={queue} enabled/>{receipt&&<p role="status">{receipt}</p>}<div className="actions"><button onClick={()=>setScreen('add')}>Add Phrase</button><button onClick={()=>setScreen('library')}>My Phrases</button></div>{screen==='add'?<PhraseRegistration onQueue={input=>{const start=performance.now();queue.enqueue(input);setReceipt(`受付記録 ${Math.round(performance.now()-start)}ms · 生成中も操作できます`);setScreen('library')}} onSave={draft=>savePhrase(storage,draft)} onHome={()=>setScreen('library')} onPractice={()=>{}} aiAllowed/>:<MyPhrases cards={cards} onHome={()=>{}} onPractice={()=>setReceipt('練習ボタンを操作できました')} onEdit={()=>{}} onDelete={async()=>{}} onDetail={()=>setReceipt('詳細ボタンを操作できました')}/>}<p className="form-note">テスト保存 {readPhrases(storage).length}枚</p></main></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/> )
