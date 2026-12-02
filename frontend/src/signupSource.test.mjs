import test from 'node:test'
import assert from 'node:assert/strict'
import {readSignupSource,rememberSignupSource,pendingSignupSource,sendSignupSource,SIGNUP_SOURCE_KEY} from './signupSource.ts'
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),map}}
const now=new Date('2026-12-03T10:00:00Z')
test('reads campaign labels and drops addresses, long numbers and other parameters',()=>{
 const value=readSignupSource('https://speakrecall.onrender.com/?utm_source=x&utm_medium=social&utm_campaign=%E6%98%A5&utm_content=a%40b.c&utm_term=09012345678&from=about&email=a@b.c',now)
 assert.deepEqual(value,{source:'x',medium:'social',campaign:'春',referrer:'about',landing_path:'/',first_seen_at:now.toISOString()})
 assert.equal(readSignupSource('https://speakrecall.onrender.com/?q=1',now),null)
 assert.equal(readSignupSource('not a url',now),null)
})
test('first touch wins, expires after 30 days, and is sent once',async()=>{
 const store=memory()
 rememberSignupSource(store,'https://speakrecall.onrender.com/?utm_source=x',now)
 rememberSignupSource(store,'https://speakrecall.onrender.com/?utm_source=note',new Date('2026-12-04T10:00:00Z'))
 assert.equal(pendingSignupSource(store,now).source,'x')
 const sent=[];await sendSignupSource(store,async value=>{sent.push(value)},now)
 assert.equal(sent.length,1);assert.equal(store.map.has(SIGNUP_SOURCE_KEY),false)
 await sendSignupSource(store,async value=>{sent.push(value)},now);assert.equal(sent.length,1)
 // A failed send keeps it for the next sign-in.
 rememberSignupSource(store,'https://speakrecall.onrender.com/?utm_source=y',now)
 await sendSignupSource(store,async()=>{throw new Error('offline')},now)
 assert.equal(pendingSignupSource(store,now).source,'y')
 // After 30 days it is gone.
 assert.equal(pendingSignupSource(store,new Date('2027-01-03T10:00:01Z')),null)
})
test('blocked storage never breaks the page',async()=>{
 const blocked={getItem(){throw new Error('blocked')},setItem(){throw new Error('blocked')},removeItem(){throw new Error('blocked')}}
 rememberSignupSource(blocked,'https://speakrecall.onrender.com/?utm_source=x',now)
 assert.equal(pendingSignupSource(blocked,now),null)
 await sendSignupSource(blocked,async()=>{throw new Error('never')},now)
})
