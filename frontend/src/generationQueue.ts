import {generateMaterials} from './api.ts'
import type {LearningChoice,PhraseSuggestion} from './api'
import type {SavedExpressionInsight} from './expressionInsight'
import {createCard} from './cloudApi.ts'
import type {PhraseDraft,StoredPhrase,StorageAccess} from './phraseStorage'
import {newId} from './ids.ts'

export type GenerationInput={japanese:string;context:string;english:string;generationId:string;choice?:LearningChoice;insight?:SavedExpressionInsight;promptLanguage?:'ja'|'en'|'paraphrase';paraphraseLevel?:'b1'|'b2'|'c1';paraphraseBase?:string;paraphraseSiblings?:string[]}
export type GenerationJob=GenerationInput&{id:string;state:'queued'|'running'|'error';error?:string;materials?:PhraseSuggestion}
type Dependencies={generate:typeof generateMaterials;save:(draft:PhraseDraft,id:string,scope:{owner:string;signal:AbortSignal})=>Promise<StoredPhrase>}
const dependencies:Dependencies={generate:generateMaterials,save:createCard}
// Navigation does not stop this queue. Browser closure pauses it until the next login.
export class GenerationQueue{
 readonly owner:string
 private storage:StorageAccess
 private deps:Dependencies
 private jobs:GenerationJob[]=[]
 private listeners=new Set<()=>void>()
 private active=false
 private lifecycle=0
 private controller:AbortController|null=null
 private onSaved:((card:StoredPhrase)=>void)|null=null
 private loadError=false
 private lastRaw:string|null=null
 constructor(storage:StorageAccess,owner:string,deps:Dependencies=dependencies){
  this.storage=storage;this.owner=owner;this.deps=deps
  try{
   const raw=storage.getItem(this.key);this.lastRaw=raw
   if(raw){const data=JSON.parse(raw);if(data.version!==1||data.owner!==owner||!Array.isArray(data.jobs)||!data.jobs.every((job:GenerationJob)=>job&&typeof job.id==='string'&&typeof job.generationId==='string'&&typeof job.japanese==='string'&&typeof job.context==='string'&&typeof job.english==='string'&&['queued','running','error'].includes(job.state)&&(!job.materials||job.materials.english===job.english)))throw new Error();this.jobs=data.jobs.map((job:GenerationJob)=>({...job,state:job.state==='running'?'queued':job.state}))}
  }catch{this.loadError=true}
 }
 private get key(){return `speakrecall.pending.v1.${this.owner}`}
 snapshot=()=>this.jobs
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener)}}
 private publish(){for(const listener of this.listeners)listener()}
 private write(jobs:GenerationJob[]){
  if(this.loadError)throw new Error('保存済みの受付記録を読み込めません。元データは変更していません。')
  if(this.storage.getItem(this.key)!==this.lastRaw)throw new Error('別のタブで受付記録が更新されました。画面を再読み込みしてください。')
  const raw=JSON.stringify({version:1,owner:this.owner,jobs});this.storage.setItem(this.key,raw);this.lastRaw=raw;this.jobs=jobs;this.publish()
 }
 enqueue(input:GenerationInput){
  if(this.jobs.length>=20)throw new Error('準備中の教材が20件あります。完了・失敗した内容を確認してください。')
  this.write([...this.jobs,{...input,id:newId(),state:'queued'}]);void this.run()
 }
 retry(id:string){this.write(this.jobs.map(job=>job.id===id?{...job,state:'queued',error:undefined}:job));void this.run()}
 start(onSaved:(card:StoredPhrase)=>void){this.lifecycle++;this.active=true;this.onSaved=onSaved;void this.run()}
 stop(){this.lifecycle++;this.active=false;this.controller?.abort();this.onSaved=null}
 private async run(){
  if(!this.active||this.controller)return
  const job=this.jobs.find(item=>item.state==='queued');if(!job)return
  const controller=new AbortController(),lifecycle=this.lifecycle;this.controller=controller
  const timer=setTimeout(()=>controller.abort(),65000)
  let current:GenerationJob={...job,state:'running'}
  const replace=()=>this.write(this.jobs.map(item=>item.id===job.id?current:item))
  try{
   replace()
   if(!current.materials){
    const materials=await this.deps.generate(job.japanese,job.context,job.english,controller.signal,job.generationId,job.choice,this.owner,job.promptLanguage,job.paraphraseLevel)
    if(controller.signal.aborted||!this.active||lifecycle!==this.lifecycle)return
    current={...current,materials:{...materials,expressionInsight:job.insight}};replace()
   }
   const materials=current.materials!
   const card=await this.deps.save({japanese:job.japanese,context:job.context,english:job.english,explanation:materials.explanation,materials,source:'ai'},job.id,{owner:this.owner,signal:controller.signal})
   if(controller.signal.aborted||!this.active||lifecycle!==this.lifecycle)return
   this.write(this.jobs.filter(item=>item.id!==job.id));this.onSaved?.(card)
  }catch(cause){
   if(this.active&&lifecycle===this.lifecycle){
    current={...current,state:'error',error:cause instanceof Error?cause.message:'教材の準備に失敗しました。'}
    try{replace()}catch{this.jobs=this.jobs.map(item=>item.id===job.id?current:item);this.publish()}
   }
  }finally{
   clearTimeout(timer);this.controller=null
   if(!this.active||lifecycle!==this.lifecycle||(controller.signal.aborted&&current.state!=='error')){this.jobs=this.jobs.map(item=>item.id===job.id&&item.state==='running'?{...item,state:'queued'}:item);this.publish()}
   if(this.active)void this.run()
  }
 }
}
