import test from 'node:test'
import assert from 'node:assert/strict'
import {BrowserCapture,pcmWave} from './webAudio.ts'

function hardware(){
 let stops=0
 const stream={getTracks:()=>[{stop:()=>{stops++}}]}
 class Recorder{
  state='inactive';mimeType='audio/webm';ondataavailable=null;onerror=null;onstop=null
  start(){this.state='recording'}
  stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob(['recorded bytes'])});this.onstop?.()})}
 }
 const recorder=new Recorder()
 return {stream,recorder,stops:()=>stops,dependencies:{getStream:async()=>stream,makeRecorder:()=>recorder}}
}
test('browser PCM conversion produces bounded mono 16kHz WAV and clips invalid samples',()=>{
 const samples=new Float32Array(16000);samples.set([0,2,-2,NaN]);const data=pcmWave(samples),view=new DataView(data)
 assert.equal(new TextDecoder().decode(data.slice(0,4)),'RIFF');assert.equal(view.getUint32(24,true),16000);assert.equal(view.getUint16(22,true),1);assert.equal(view.getUint16(34,true),16);assert.equal(view.getUint32(40,true),32000)
 assert.equal(view.getInt16(46,true),32767);assert.equal(view.getInt16(48,true),-32768);assert.equal(view.getInt16(50,true),0)
 assert.throws(()=>pcmWave(new Float32Array(4799)));assert.throws(()=>pcmWave(new Float32Array(240001)))
})
test('normal stop releases microphone tracks and returns the complete recording once',async()=>{
 const h=hardware();let ended=0;const capture=new BrowserCapture(()=>ended++,()=>assert.fail('Unexpected error'),h.dependencies)
 await capture.start();const blob=await capture.finish();assert.equal(await blob.text(),'recorded bytes');assert.equal(h.stops(),1);assert.equal(ended,1);capture.cancel()
})
test('closing while microphone permission is pending releases a late stream and never starts recording',async()=>{
 const h=hardware();let grant,created=0
 const dependencies={getStream:()=>new Promise(resolve=>{grant=resolve}),makeRecorder:()=>{created++;return h.recorder}}
 const capture=new BrowserCapture(()=>assert.fail('No upload after cancel'),()=>{},dependencies),start=capture.start();capture.cancel();grant(h.stream)
 await assert.rejects(start,{name:'AbortError'});assert.equal(h.stops(),1);assert.equal(created,0)
})
test('cancelled recordings never dispatch transcription and release the microphone',async()=>{
 const h=hardware();let ended=0;const capture=new BrowserCapture(()=>ended++,()=>{},h.dependencies)
 await capture.start();capture.cancel();await assert.rejects(capture.finish(),{name:'AbortError'});assert.equal(h.stops(),1);assert.equal(ended,0)
})
test('unsupported recorder construction and oversized input stop capture without upload',async()=>{
 const h=hardware(),failure=[];let ended=0
 const bad=new BrowserCapture(()=>ended++,error=>failure.push(error),{getStream:async()=>h.stream,makeRecorder:()=>{throw Error('unsupported')}})
 await assert.rejects(bad.start(),/unsupported/);assert.equal(h.stops(),1)
 const good=hardware(),capture=new BrowserCapture(()=>ended++,error=>failure.push(error),good.dependencies);await capture.start();good.recorder.ondataavailable({data:new Blob([new Uint8Array(2000001)])})
 assert.equal(good.stops(),1);assert.equal(ended,0);assert.equal(failure.length,1)
})

test('PCM accepts 15 seconds and rejects anything longer',()=>{
 assert.equal(pcmWave(new Float32Array(240000)).byteLength,480044)
 assert.throws(()=>pcmWave(new Float32Array(240001)))
})
