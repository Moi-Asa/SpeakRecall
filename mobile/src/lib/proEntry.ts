import {NativeApiError} from './apiClient';
import {store} from './store';
import type {ApiUsage} from '../../../shared/apiContract';
/** Opens the Pro sheet from anywhere; NativeApp listens. */
const listeners=new Set<()=>void>();
export const openPro=()=>listeners.forEach(open=>open());
export const onOpenPro=(open:()=>void)=>{listeners.add(open);return()=>{listeners.delete(open)}};
/** Limits that Pro lifts: the learner's own monthly cards and daily voice answers, and the shared Free pool and budget, which never stop Pro. */
const LIFTED=['monthly_quota','voice_quota','service_quota','free_ai_budget'];
export const offersPro=(cause:unknown,usage?:Pick<ApiUsage,'plan'>|null)=>
 store.available&&usage?.plan!=='pro'&&cause instanceof NativeApiError&&LIFTED.includes(cause.code??'');
/** Opens the Pro sheet by itself once per limit and launch; afterwards the link next to the message is enough. */
const shown=new Set<string>();
export function suggestPro(cause:unknown,usage?:Pick<ApiUsage,'plan'>|null){
 if(!offersPro(cause,usage))return false;
 const code=(cause as NativeApiError).code!;
 if(!shown.has(code)){shown.add(code);openPro()}
 return true;
}
