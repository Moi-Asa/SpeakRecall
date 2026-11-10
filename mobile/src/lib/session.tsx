import {createContext,useContext,useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import type {Session} from '@supabase/supabase-js'
import {AppState} from 'react-native'
import {supabase} from './supabase'
const Context=createContext<{session:Session|null;ready:boolean;error:string}>({session:null,ready:false,error:''})
export function SessionProvider({children}:{children:ReactNode}){
 const [session,setSession]=useState<Session|null>(null),[ready,setReady]=useState(false),[error,setError]=useState('')
 useEffect(()=>{
  const client=supabase;if(!client){setReady(true);return}
  let alive=true,version=0
  const {data}=client.auth.onAuthStateChange((_event,next)=>{version++;if(alive){setSession(next);setReady(true)}})
  const snapshot=version
  void client.auth.getSession().then(({data,error})=>{if(!alive||snapshot!==version)return;if(error){setError('ログイン状態を復元できませんでした。');setSession(null)}else setSession(data.session);setReady(true)}).catch(()=>{if(alive){setError('ログイン状態を復元できませんでした。');setReady(true)}})
  const update=(state:string|null|undefined)=>{if(state==='active')client.auth.startAutoRefresh();else client.auth.stopAutoRefresh()}
  update(AppState.currentState);const subscription=AppState.addEventListener('change',update)
  return()=>{alive=false;data.subscription.unsubscribe();subscription.remove();client.auth.stopAutoRefresh()}
 },[])
 return <Context.Provider value={{session,ready,error}}>{children}</Context.Provider>
}
export const useSession=()=>useContext(Context)
