import test from 'node:test'
import assert from 'node:assert/strict'
import {createVoiceApi} from './voiceApi.ts'
test('web voice sends WAV and corrected English to the authenticated backend, without supplying reference text',async()=>{
 const calls=[],api=createVoiceApi('owner',async owner=>{assert.equal(owner,'owner');return {Authorization:'Bearer user-token'}},async(url,request)=>{calls.push({url,request});return new Response(JSON.stringify(url.endsWith('/evaluations')?{meaning:'correct',grammar:'correct',target:'missing',confidence:'high',feedback:'意味は合っています。',label:'もう一歩',recommended_rating:'not_yet'}:{transcript:'I stayed home in the end.'}),{status:200})},'https://api.example')
 const signal=new AbortController().signal,audio=new ArrayBuffer(8);await api.transcribe('card','card-a1','request',audio,signal)
 assert.equal(calls[0].request.body,audio);assert.equal(calls[0].request.headers['Content-Type'],'audio/wav')
 await api.evaluate('card','card-a1','evaluation','I stayed home in the end.',signal)
 const payload=JSON.parse(calls[1].request.body);assert.equal(payload.transcript,'I stayed home in the end.');assert.equal('reference' in payload,false);assert.equal(calls[1].request.headers.Authorization,'Bearer user-token')
})
test('anonymous access and account changes during response decoding never expose voice data',async()=>{
 let calls=0;const anonymous=createVoiceApi('owner',async()=>({}),async()=>{calls++;throw Error('No request')})
 await assert.rejects(anonymous.access(new AbortController().signal),/ログイン/);assert.equal(calls,0)
 let changed=false
 const api=createVoiceApi('owner',async()=>{if(changed)throw Error('Owner changed');return {Authorization:'Bearer user-token'}},async()=>({ok:true,json:async()=>{changed=true;return {transcript:'private'}}}))
 await assert.rejects(api.transcribe('card','question','id',new ArrayBuffer(1),new AbortController().signal),/Owner changed/)
})
test('provider details remain private and Pro/budget failures permit normal practice',async()=>{
 const api=createVoiceApi('owner',async()=>({Authorization:'Bearer user-token'}),async()=>new Response(JSON.stringify({detail:{code:'voice_budget',message:'private provider diagnostics'}}),{status:429}))
 await assert.rejects(api.access(new AbortController().signal),error=>error.code==='voice_budget'&&!error.message.includes('private')&&error.message.includes('通常の復習'))
})
test('malformed successful assessments are not presented as an AI recommendation',async()=>{
 const api=createVoiceApi('owner',async()=>({Authorization:'Bearer user-token'}),async()=>new Response(JSON.stringify({recommended_rating:'recalled'}),{status:200}))
 await assert.rejects(api.evaluate('card','exercise','id','answer',new AbortController().signal),/評価の形式/)
})

test('Bad includes bounded issue and fix; malformed or overlong details are rejected',async()=>{
 const base={meaning:'incorrect',grammar:'correct',target:'used',confidence:'high',feedback:'意味が異なります。',label:'Bad',recommended_rating:'not_yet',mistake:'肯定になっています。',improvement:'否定形にしましょう。'}
 const apiFor=value=>createVoiceApi('owner',async()=>({Authorization:'Bearer user-token'}),async()=>new Response(JSON.stringify(value),{status:200}))
 const result=await apiFor(base).evaluate('card','exercise','id','answer',new AbortController().signal)
 assert.equal(result.mistake,base.mistake);assert.equal(result.improvement,base.improvement)
 for(const extra of [{mistake:'長'.repeat(33)},{improvement:'長'.repeat(49)},{mistake:123},{nuance:'長'.repeat(61)},{nuance:123}])await assert.rejects(apiFor({...base,...extra}).evaluate('card','exercise','id','answer',new AbortController().signal),/評価の形式/)
})

test('demo explicitly uses anonymous limited routes and includes only its local question',async()=>{
 const calls=[],q={prompt:'挨拶して',reference:'Hello',target:'',forms:[],practice_type:'expression',context:'',partner:''}
 const api=createVoiceApi('local',async()=>{throw Error('No session access')},async(url,request)=>{calls.push({url,request});return new Response(JSON.stringify(url.endsWith('/access')?{enabled:true}:url.includes('transcriptions')?{transcript:'Hello'}:{meaning:'correct',grammar:'correct',target:'not_required',confidence:'high',feedback:'OK',label:'Perfect',recommended_rating:'recalled'}))},'https://example.test',q)
 const signal=new AbortController().signal
 await api.access(signal);await api.transcribe('local','local','id',new ArrayBuffer(8),signal);await api.evaluate('local','local','id2','Hello',signal)
 assert.ok(calls.every(c=>c.url.includes('/demo/voice/')))
 assert.ok(calls.every(c=>!c.request.headers.Authorization))
 assert.deepEqual(JSON.parse(calls[2].request.body).question,q)
})
