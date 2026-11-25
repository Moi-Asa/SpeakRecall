import type {VoiceAccess} from './voice.ts';
/** The last known answer, so a question does not wait for the server. Display only: every voice request is still checked there. */
export const VOICE_ACCESS_FRESH_MS=10*60*1000;
export const voiceAccessKey=(owner:string)=>`speakrecall.voice-access.v1.${owner}`;
const known=new Map<string,{value:VoiceAccess;at:number}>();
const valid=(value:any):value is VoiceAccess=>typeof value?.enabled==='boolean'&&(value.reason===null||typeof value.reason==='string')&&Number.isFinite(value.max_seconds);
export function rememberVoiceAccess(owner:string,value:VoiceAccess,now=Date.now()):string|null{
 if(!valid(value))return null;
 known.set(owner,{value,at:now});return JSON.stringify({owner,value});
}
export function knownVoiceAccess(owner:string,now=Date.now()):{value:VoiceAccess;fresh:boolean}|null{
 const entry=known.get(owner);return entry?{value:entry.value,fresh:now>=entry.at&&now-entry.at<VOICE_ACCESS_FRESH_MS}:null;
}
export const forgetVoiceAccess=(owner:string)=>{known.delete(owner)};
/** A saved answer opens the microphone at once, but is always checked again. A saved refusal is not used. */
export function savedVoiceAccess(owner:string,raw:string|null):VoiceAccess|null{
 try{const data=JSON.parse(raw??'null');return data?.owner===owner&&valid(data.value)&&data.value.enabled?data.value:null}catch{return null}
}
