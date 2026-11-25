import test from 'node:test'
import assert from 'node:assert/strict'
import {rememberVoiceAccess,knownVoiceAccess,forgetVoiceAccess,savedVoiceAccess,voiceAccessKey,VOICE_ACCESS_FRESH_MS} from '../../shared/voiceAccessCache.ts'
import {cacheLibrary,clearLibraryCache} from './libraryCache.ts'
const on={enabled:true,reason:null,max_seconds:15},off={enabled:false,reason:'voice_pro_required',max_seconds:15}
test('voice access is kept per account, becomes stale, and can be forgotten',()=>{
 rememberVoiceAccess('a',on,1000)
 assert.deepEqual(knownVoiceAccess('a',1000),{value:on,fresh:true})
 assert.equal(knownVoiceAccess('a',1000+VOICE_ACCESS_FRESH_MS).fresh,false)
 assert.equal(knownVoiceAccess('a',999).fresh,false)
 assert.equal(knownVoiceAccess('b'),null)
 forgetVoiceAccess('a');assert.equal(knownVoiceAccess('a'),null)
})
test('a saved answer is used only for its own account and only when it was allowed',()=>{
 const raw=rememberVoiceAccess('a',on)
 assert.deepEqual(savedVoiceAccess('a',raw),on);assert.equal(savedVoiceAccess('b',raw),null)
 assert.equal(savedVoiceAccess('a',rememberVoiceAccess('a',off)),null)
 for(const bad of [null,'','{','{"owner":"a"}','{"owner":"a","value":{"enabled":"yes"}}'])assert.equal(savedVoiceAccess('a',bad),null)
 assert.equal(rememberVoiceAccess('c',{enabled:true}),null);assert.equal(knownVoiceAccess('c'),null)
 forgetVoiceAccess('a')
})
test('clearing an account also clears its voice access',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 cacheLibrary(storage,'a',[],null);storage.setItem(voiceAccessKey('a'),rememberVoiceAccess('a',on));storage.setItem(voiceAccessKey('b'),rememberVoiceAccess('b',on))
 clearLibraryCache(storage,'a')
 assert.equal(map.has(voiceAccessKey('a')),false);assert.equal(knownVoiceAccess('a'),null);assert.equal(map.has(voiceAccessKey('b')),true)
 forgetVoiceAccess('b')
})
