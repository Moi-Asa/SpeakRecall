export function pcmWave(samples:Float32Array):ArrayBuffer{
 if(samples.length<4800||samples.length>240000)throw Error('録音は0.3〜15秒にしてください。')
 const buffer=new ArrayBuffer(44+samples.length*2),view=new DataView(buffer)
 const ascii=(offset:number,text:string)=>{for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i))}
 ascii(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ')
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true)
 view.setUint32(24,16000,true);view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true)
 ascii(36,'data');view.setUint32(40,samples.length*2,true)
 for(let i=0;i<samples.length;i++){const value=Number.isFinite(samples[i])?Math.max(-1,Math.min(1,samples[i])):0;view.setInt16(44+i*2,Math.round(value*(value<0?32768:32767)),true)}
 return buffer
}

export async function recordingWave(blob:Blob):Promise<ArrayBuffer>{
 if(blob.size>2000000)throw Error('録音が大きすぎます。短く録音し直してください。')
 const context=new AudioContext()
 try{
  const decoded=await context.decodeAudioData(await blob.arrayBuffer())
  if(decoded.duration<.3||decoded.duration>15)throw Error('録音は0.3〜15秒にしてください。')
  const offline=new OfflineAudioContext(1,Math.round(decoded.duration*16000),16000)
  const source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start()
  return pcmWave((await offline.startRendering()).getChannelData(0))
 }finally{await context.close().catch(()=>{})}
}

type CaptureDependencies={getStream:()=>Promise<MediaStream>;makeRecorder:(stream:MediaStream)=>MediaRecorder}
const browserCapture:CaptureDependencies={
 getStream:()=>navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false}),
 makeRecorder:stream=>{
  const type=['audio/webm;codecs=opus','audio/mp4','audio/webm'].find(value=>MediaRecorder.isTypeSupported(value))
  return new MediaRecorder(stream,type?{mimeType:type,audioBitsPerSecond:64000}:{audioBitsPerSecond:64000})
 }
}
export class BrowserCapture{
 private stream:MediaStream|null=null
 private recorder:MediaRecorder|null=null
 private chunks:Blob[]=[]
 private bytes=0
 private cancelled=false
 private timer:ReturnType<typeof setTimeout>|undefined
 private meter:ReturnType<typeof setInterval>|undefined
 private context:AudioContext|null=null
 private resolve!:(blob:Blob)=>void
 private reject!:(cause:Error)=>void
 private complete:Promise<Blob>
 private stopped:()=>void
 private failed:(cause:Error)=>void
 private dependencies:CaptureDependencies
 constructor(stopped:()=>void,failed:(cause:Error)=>void,dependencies:CaptureDependencies=browserCapture){
  this.stopped=stopped;this.failed=failed;this.dependencies=dependencies
  this.complete=new Promise((resolve,reject)=>{this.resolve=resolve;this.reject=reject});void this.complete.catch(()=>{})
 }
 async start(){
  const stream=await this.dependencies.getStream()
  if(this.cancelled){stream.getTracks().forEach(track=>track.stop());throw new DOMException('Cancelled','AbortError')}
  this.stream=stream
  try{
   const recorder=this.dependencies.makeRecorder(stream);this.recorder=recorder
   recorder.ondataavailable=event=>{
    if(this.cancelled)return
    this.bytes+=event.data.size
    if(this.bytes>2000000){this.fail(Error('録音が大きすぎます。短く録音し直してください。'));return}
    this.chunks.push(event.data)
   }
   recorder.onerror=()=>this.fail(Error('録音できませんでした。通常の復習へ戻れます。'))
   recorder.onstop=()=>{
    this.releaseTracks();clearTimeout(this.timer)
    if(this.cancelled)return
    this.resolve(new Blob(this.chunks,{type:recorder.mimeType}));this.chunks=[];this.stopped()
   }
   recorder.start(100);
   if(typeof AudioContext!=='undefined'){
    try{
     const context=new AudioContext();this.context=context;void context.resume().catch(()=>{});
     const analyser=context.createAnalyser();analyser.fftSize=1024;context.createMediaStreamSource(stream).connect(analyser);
     const samples=new Float32Array(analyser.fftSize);let lastSound=0;
     this.meter=setInterval(()=>{analyser.getFloatTimeDomainData(samples);let power=0;for(const sample of samples)power+=sample*sample;
      if(Math.sqrt(power/samples.length)>.01)lastSound=Date.now();else if(lastSound&&Date.now()-lastSound>=2000)this.stop();},100);
    }catch{/* The hard recording cap still applies if metering is unavailable. */}
   }
   this.timer=setTimeout(()=>this.stop(),14500)
  }catch(cause){this.cancel();throw cause}
 }
 stop(){if(this.recorder?.state==='recording'||this.recorder?.state==='paused')this.recorder.stop()}
 finish(){this.stop();return this.complete}
 private releaseTracks(){clearInterval(this.meter);void this.context?.close().catch(()=>{});this.context=null;this.stream?.getTracks().forEach(track=>track.stop());this.stream=null}
 private fail(cause:Error){this.cancel();this.failed(cause)}
 cancel(){
  this.cancelled=true;clearTimeout(this.timer)
  if(this.recorder){this.recorder.ondataavailable=null;this.recorder.onstop=null;this.recorder.onerror=null;this.stop()}
  this.releaseTracks();this.chunks=[];this.reject(new DOMException('Cancelled','AbortError'))
 }
}
