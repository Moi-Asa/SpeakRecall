import test from 'node:test'
import assert from 'node:assert/strict'
import {chunkedStorage} from '../src/lib/chunkedStorage.ts'
import {createNativeApi} from '../src/lib/apiClient.ts'
import {validatePublicConfig} from '../src/lib/publicConfig.ts'
import {mobileCallbackCode,isPublicSupabaseKey} from '../../shared/publicConfig.ts'
function store(){const map=new Map();let seq=0;const driver={getItemAsync:async key=>map.get(key)??null,setItemAsync:async(key,value)=>{assert.ok(Buffer.byteLength(value)<=2048);map.set(key,value)},deleteItemAsync:async key=>{map.delete(key)}};return {map,driver,storage:chunkedStorage(driver,()=>String(++seq))}}
test('large Unicode auth sessions survive round trips; remove clears every encrypted chunk',async()=>{
 const {storage,map}=store(),value=JSON.stringify({token:'x'.repeat(5000),name:'あ😀'.repeat(2000)})
 await storage.setItem('session',value);assert.equal(await storage.getItem('session'),value)
 await storage.setItem('session','short');assert.equal(map.size,2);assert.equal(await storage.getItem('session'),'short')
 await storage.removeItem('session');assert.equal(map.size,0)
})
test('failed replacement preserves the last complete session, then storage can recover',async()=>{
 const {storage,map,driver}=store();await storage.setItem('session','valid')
 const write=driver.setItemAsync;driver.setItemAsync=async(key,value)=>{if(key==='session.index')throw Error('keychain unavailable');return write(key,value)}
 await assert.rejects(storage.setItem('session','new'.repeat(1000)))
 assert.equal(await storage.getItem('session'),'valid');assert.equal(map.size,2)
 driver.setItemAsync=write;await storage.setItem('session','recovered');assert.equal(await storage.getItem('session'),'recovered')
})
test('concurrent storage operations serialize; missing chunks never restore a partial token',async()=>{
 const {storage,map}=store();await Promise.all([storage.setItem('session','one'),storage.setItem('session','two')]);assert.equal(await storage.getItem('session'),'two')
 const key=[...map.keys()].find(key=>key!=='session.index');map.delete(key);await assert.rejects(storage.getItem('session'))
})
test('only exact native callback routes with one code are accepted; implicit tokens rejected',()=>{
 assert.equal(mobileCallbackCode('speakrecall://auth/callback?code=hello'),'hello')
 for(const url of ['https://evil.example/auth/callback?code=a','speakrecall://evil/callback?code=a','speakrecall://auth/callback/extra?code=a','speakrecall://auth/callback?code=a&code=b','speakrecall://auth/callback#access_token=x'])assert.equal(mobileCallbackCode(url),null)
 assert.throws(()=>mobileCallbackCode('speakrecall://auth/callback?error=access_denied'))
})
test('public keys and transport config reject service credentials and unsafe origins',()=>{
 assert.equal(isPublicSupabaseKey('sb_secret_never_embed'),false)
 const jwt='eyJ.'+btoa(JSON.stringify({role:'service_role'}))+'.signature'
 assert.equal(isPublicSupabaseKey(jwt),false)
 assert.equal(validatePublicConfig('https://api.example','https://project.supabase.co','sb_publishable_test'),true)
 assert.equal(validatePublicConfig('http://api.example','https://project.supabase.co','sb_publishable_test',true),false)
 assert.equal(validatePublicConfig('http://192.168.1.2:8000','https://project.supabase.co','sb_publishable_test',true),true)
 assert.equal(validatePublicConfig('http://192.168.1.2:8000','https://project.supabase.co','sb_publishable_test',false),false)
 const credentialFixture=new URL('https://api.example');credentialFixture.username='test-user';credentialFixture.password='test-password'
 assert.equal(validatePublicConfig(credentialFixture.toString(),'https://project.supabase.co','sb_publishable_test'),false)
})
test('authenticated API sends only the user bearer and rejects an owner change',async()=>{
 let session={accessToken:'user-token',owner:'a'};let called=0
 const api=createNativeApi('https://api.example',async()=>session,async(url,init)=>{called++;assert.equal(url,'https://api.example/api/v1/bootstrap');assert.equal(init.headers.Authorization,'Bearer user-token');session={accessToken:'other',owner:'b'};return Response.json({cards:[]})})
 await assert.rejects(api.bootstrap(),/アカウント/);assert.equal(called,1)
})
test('anonymous health never sends credentials and anonymous bootstrap never requests data',async()=>{
 const api=createNativeApi('https://api.example/',async()=>null,async(url,init)=>{assert.equal(url,'https://api.example/api/v1/health');assert.equal(init.headers.Authorization,undefined);return Response.json({status:'healthy'})})
 assert.equal((await api.health()).status,'healthy');await assert.rejects(api.bootstrap(),/ログイン/)
})
test('API errors do not expose raw server messages',async()=>{
 const api=createNativeApi('https://api.example',async()=>({accessToken:'token',owner:'a'}),async()=>Response.json({secret:'not-for-client'},{status:403}))
 await assert.rejects(api.bootstrap(),error=>{assert.doesNotMatch(error.message,/not-for-client/);assert.match(error.message,/まだ利用できません/);return true})
})
test('oversized and empty callback codes are rejected before session exchange',()=>{
 assert.equal(mobileCallbackCode('speakrecall://auth/callback?code='+('x'.repeat(2049))),null)
 assert.equal(mobileCallbackCode('speakrecall://auth/callback?code='),null)
})
