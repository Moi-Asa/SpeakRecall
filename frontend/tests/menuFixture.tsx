import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import MyPhrases from '../src/MyPhrases'
import BottomNav from '../src/BottomNav'
import type {StoredPhrase} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'
const samples=Array.from({length:30},(_,i)=>({id:`menu-${i}`,japanese:`テスト${i+1}`,english:`Test phrase ${i+1}.`,context:'',explanation:'',materials:null,source:'manual',createdAt:new Date().toISOString()} as StoredPhrase))
export function Fixture(){const [cards,setCards]=useState(samples),[action,setAction]=useState('なし');return <main className="app"><p>ASA-87 モック · 実API呼び出しなし</p><p role="status">操作: {action}</p><MyPhrases cards={cards} onHome={()=>setAction('Review')} onPractice={card=>setAction(`練習 ${card.id}`)} onEdit={card=>setAction(`編集 ${card.id}`)} onDetail={card=>setAction(`詳細 ${card.id}`)} onDelete={async card=>{if(new URLSearchParams(location.search).has("failDelete"))throw Error("simulated failure");setCards(list=>list.filter(item=>item.id!==card.id));setAction(`削除 ${card.id}`)}}/><BottomNav current="library" onHome={()=>setAction('Review')} onAdd={()=>setAction('Add')} onPhrases={()=>setAction('Phrases')}/></main>}
createRoot(document.getElementById('root')!).render(<Fixture/> )
