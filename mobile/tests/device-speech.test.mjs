import test from 'node:test'
import assert from 'node:assert/strict'
import {DeviceSpeechCapture} from '../src/lib/deviceSpeechCapture.ts'

function fixture(permission=async()=>({granted:true})){
 const handlers=new Map(),calls=[]
 const module={requestPermissionsAsync:permission,start:options=>calls.push(options),stop:()=>{},abort:()=>calls.push('abort'),
  addListener:(name,fn)=>{handlers.set(name,fn);return {remove:()=>handlers.delete(name)}}}
 const results=[],errors=[],capture=new DeviceSpeechCapture(module,value=>results.push(value),value=>errors.push(value))
 return {capture,module,handlers,calls,results,errors}
}
test('device recognition is offline only, does not persist audio and returns editable text',async()=>{
 const f=fixture();await f.capture.start()
 assert.equal(f.calls[0].requiresOnDeviceRecognition,true)
 assert.equal(f.calls[0].recordingOptions.persist,false)
 f.handlers.get('result')({results:[{transcript:'No way!'}]})
 f.handlers.get('end')()
 assert.deepEqual(f.results,['No way!']);assert.equal(f.handlers.size,0)
})
test('cancel during permission cannot start recognition or disclose a late result',async()=>{
 let resolve;const f=fixture(()=>new Promise(done=>{resolve=done}))
 const task=f.capture.start();f.capture.cancel();resolve({granted:true});await task
 assert.deepEqual(f.calls,['abort']);assert.deepEqual(f.results,[])
})
test('recognition error does not silently call a cloud service',async()=>{
 const f=fixture();await f.capture.start();f.handlers.get('error')({error:'not-available'})
 assert.equal(f.errors.length,1);assert.equal(f.results.length,0);assert.equal(f.handlers.size,0)
})

test('interim text is emitted while recording and late results after cancel are ignored',async()=>{
 const handlers=new Map(),partial=[],complete=[]
 const module={requestPermissionsAsync:async()=>({granted:true}),start:()=>{},stop:()=>{},abort:()=>{},addListener:(name,fn)=>{handlers.set(name,fn);return {remove:()=>handlers.delete(name)}}}
 const capture=new DeviceSpeechCapture(module,text=>complete.push(text),()=>{},text=>partial.push(text))
 await capture.start();const result=handlers.get('result')
 result({results:[{transcript:'I used'}]});result({results:[{transcript:'I used to work here.'}]})
 assert.deepEqual(partial,['I used','I used to work here.']);assert.deepEqual(complete,[])
 capture.cancel();result({results:[{transcript:'late private text'}]});assert.equal(partial.length,2)
})

test('a new session ignores the end of the session it replaced',async()=>{
 const f=fixture();await f.capture.start()
 f.handlers.get('end')()
 assert.deepEqual([f.results,f.errors],[[],[]]);assert.ok(f.handlers.size>0)
 f.handlers.get('start')();f.handlers.get('result')({results:[{transcript:'Say it again.'}]});f.handlers.get('end')()
 assert.deepEqual(f.results,['Say it again.'])
})
test('stopping still ends a session that never showed signs of life',async()=>{
 const f=fixture();await f.capture.start();f.capture.stop();f.handlers.get('end')()
 assert.deepEqual(f.results,[]);assert.equal(f.errors.length,1)
})
