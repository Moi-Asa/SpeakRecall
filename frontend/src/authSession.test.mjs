import {test} from 'node:test'
import assert from 'node:assert/strict'
import {googleLogin,watchSession,oauthCallbackMessage} from './authSession.ts'
for(const origin of ['http://127.0.0.1:5174','http://192.168.1.10:5174','https://speakrecall.example']){
 test(`Google redirect preserves current origin ${origin}`,async()=>{
  let input
  await googleLogin({signInWithOAuth:async value=>{input=value;return {error:null}}},origin)
  assert.deepEqual(input,{provider:'google',options:{redirectTo:origin,queryParams:{prompt:'select_account'}}})
 })
}
test('OAuth errors are generic and do not reveal provider details',async()=>{
 await assert.rejects(googleLogin({signInWithOAuth:async()=>({error:{message:'private-secret'}})},'http://127.0.0.1:5174'),error=>error.message.includes('Googleログイン')&&!error.message.includes('private-secret'))
})
function fixture(){
 let callback,resolve,unsubscribed=false
 const pending=new Promise(done=>{resolve=done})
 const auth={getSession:()=>pending,onAuthStateChange:fn=>{callback=fn;return {data:{subscription:{unsubscribe:()=>{unsubscribed=true}}}}}}
 return {auth,resolve:value=>resolve(value),emit:(event,id)=>callback(event,id?{user:{id}}:null),closed:()=>unsubscribed}
}
const flush=()=>new Promise(resolve=>setTimeout(resolve,0))
test('OAuth callback distinguishes signup refusal and cancellation without displaying raw descriptions',()=>{
 assert.match(oauthCallbackMessage('http://127.0.0.1:5174/#error=access_denied&error_code=signup_disabled&error_description=private-secret'),/登録を確認できませんでした/)
 assert.match(oauthCallbackMessage('http://127.0.0.1:5174/?error=access_denied&error_description=private-secret'),/キャンセル/)
 assert.ok(!oauthCallbackMessage('http://127.0.0.1:5174/#error=unknown&error_description=private-secret').includes('private-secret'))
 assert.equal(oauthCallbackMessage('http://127.0.0.1:5174/#access_token=private-secret'),'')
})
test('reload restores session and repeated sign-in does not reset the active screen',async()=>{
 const f=fixture(),users=[]
 const stop=watchSession(f.auth,id=>users.push(id),()=>assert.fail('unexpected auth error'))
 f.resolve({data:{session:{user:{id:'a'}}},error:null});await flush()
 f.emit('SIGNED_IN','a');f.emit('TOKEN_REFRESHED','a')
 assert.deepEqual(users,['a'])
 f.emit('SIGNED_OUT');assert.deepEqual(users,['a',null]);stop();assert.equal(f.closed(),true)
})
test('a stale startup result cannot sign a logged-out user back in',async()=>{
 const f=fixture(),users=[]
 const stop=watchSession(f.auth,id=>users.push(id),()=>{})
 f.emit('SIGNED_OUT');f.resolve({data:{session:{user:{id:'old'}}},error:null});await flush()
 assert.deepEqual(users,[null]);stop()
})
test('account changes propagate and disposed listeners cannot change state',async()=>{
 const f=fixture(),users=[]
 const stop=watchSession(f.auth,id=>users.push(id),()=>{})
 f.emit('SIGNED_IN','a');f.emit('SIGNED_IN','b');stop();f.emit('SIGNED_OUT')
 f.resolve({data:{session:null},error:null});await flush()
 assert.deepEqual(users,['a','b'])
})
test('session restoration failure shows login and then a safe error',async()=>{
 const f=fixture(),events=[]
 const stop=watchSession(f.auth,id=>events.push(id),()=>events.push('error'))
 f.resolve({data:{session:null},error:{message:'private'}});await flush()
 assert.deepEqual(events,[null,'error']);stop()
})
