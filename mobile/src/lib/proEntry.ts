import {NativeApiError} from './apiClient';
import {store} from './store';
/** Opens the Pro sheet from anywhere; NativeApp listens. */
const listeners=new Set<()=>void>();
export const openPro=()=>listeners.forEach(open=>open());
export const onOpenPro=(open:()=>void)=>{listeners.add(open);return()=>{listeners.delete(open)}};
/** Only a personal limit leads to Pro. A full free pool or a provider problem does not. */
export const offersPro=(cause:unknown)=>store.available&&cause instanceof NativeApiError&&['monthly_quota','voice_quota'].includes(cause.code??'');
