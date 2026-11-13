import test from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import sdk from '@supabase/supabase-js/package.json' with {type:'json'}
import {createBrowserAuth} from './browserAuth.ts'
const url='https://optimization-test.supabase.co',key='public-test-key'
const storageKey='sb-optimization-test-auth-token'
const header=`supabase-js/${sdk.version}; runtime=web`
function make(lean,initial){
 const values=new Map(initial?[[storageKey,JSON.stringify(initial)]]:[]),calls=[]
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}
 const fetch=async(input,options={})=>{
  calls.push({url:String(input),method:options.method,headers:Object.fromEntries(new Headers(options.headers)),body:options.body?JSON.parse(options.body):undefined})
  const response=String(input).includes('/token')?session():{}
  return new Response(JSON.stringify(response),{status:200,headers:{'Content-Type':'application/json'}})
 }
 const auth=lean?createBrowserAuth(url,key,{storage,fetch,skipAutoInitialize:true}).auth:createClient(url,key,{auth:{storage,skipAutoInitialize:true,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},global:{fetch,headers:{'X-Client-Info':header}}}).auth
 return {auth,calls,values}
}
function session(){return {access_token:'synthetic-access',refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'synthetic-user',aud:'authenticated',email:'learner@example.invalid'}}}
test('lean client keeps the original browser URL, session namespace and auth defaults',()=>{
 const baseline=make(false),lean=make(true)
 for(const field of ['url','storageKey','autoRefreshToken','persistSession','detectSessionInUrl','flowType','hasCustomAuthorizationHeader','headers'])assert.deepEqual(lean.auth[field],baseline.auth[field],field)
 assert.equal(lean.auth.storageKey,storageKey)
 baseline.auth.stopAutoRefresh();lean.auth.stopAutoRefresh()
})
test('existing saved sessions are read without migration or logout',async()=>{
 for(const lean of [false,true]){
  const value=session(),client=make(lean,value)
  await client.auth.initialize()
  const result=await client.auth.getSession()
  assert.equal(result.error,null);assert.equal(result.data.session.access_token,value.access_token)
  assert.equal(result.data.session.user.id,value.user.id);assert.equal(client.calls.length,0)
  client.auth.stopAutoRefresh()
 }
})
test('expired saved sessions refresh through the same endpoint and keep the storage namespace',async()=>{
 const requests=[]
 for(const lean of [false,true]){
  const client=make(lean,{...session(),expires_at:1})
  await client.auth.initialize()
  const result=await client.auth.getSession()
  assert.equal(result.error,null);assert.equal(result.data.session.user.id,'synthetic-user')
  assert.ok(client.calls.some(call=>call.url.includes('grant_type=refresh_token')))
  assert.ok(client.values.has(storageKey))
  requests.push(client.calls);client.auth.stopAutoRefresh()
 }
 assert.deepEqual(requests[1],requests[0])
})
test('OTP invite policy, password, refresh and signout requests match the original client',async()=>{
 const records=[]
 for(const lean of [false,true]){
  const client=make(lean);await client.auth.initialize()
  const otp=await client.auth.signInWithOtp({email:'learner@example.invalid',options:{shouldCreateUser:false,emailRedirectTo:'https://example.invalid'}})
  assert.equal(otp.error,null)
  const login=await client.auth.signInWithPassword({email:'learner@example.invalid',password:'synthetic-password'})
  assert.equal(login.error,null);assert.equal(login.data.session.user.id,'synthetic-user')
  const refresh=await client.auth.refreshSession();assert.equal(refresh.error,null)
  const logout=await client.auth.signOut();assert.equal(logout.error,null)
  assert.equal(client.values.has(storageKey),false)
  assert.equal(client.calls.find(c=>c.url.includes('/otp')).body.create_user,false)
  records.push(client.calls);client.auth.stopAutoRefresh()
 }
 assert.deepEqual(records[1],records[0])
})
test('Google OAuth URL and auth events match without navigating or contacting a real service',async()=>{
 const results=[]
 for(const lean of [false,true]){
  const client=make(lean);await client.auth.initialize()
  const events=[],{data}=client.auth.onAuthStateChange(event=>events.push(event))
  const oauth=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:'https://example.invalid',queryParams:{prompt:'select_account'},skipBrowserRedirect:true}})
  assert.equal(oauth.error,null)
  await client.auth.signInWithPassword({email:'learner@example.invalid',password:'synthetic-password'})
  await client.auth.signOut()
  results.push({url:oauth.data.url,events});data.subscription.unsubscribe();client.auth.stopAutoRefresh()
 }
 assert.deepEqual(results[1],results[0])
 assert.ok(results[0].events.includes('SIGNED_IN'));assert.ok(results[0].events.includes('SIGNED_OUT'))
})
