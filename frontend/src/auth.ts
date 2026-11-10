import {isPublicSupabaseKey} from '../../shared/publicConfig.ts'
import {createClient} from '@supabase/supabase-js'
import {setTokenProvider} from './session'
import {oauthCallbackMessage} from './authSession'
// Capture before the SDK consumes the callback URL. Never retain tokens/descriptions.
export const oauthReturnMessage=oauthCallbackMessage(window.location.href)
const url=import.meta.env.VITE_SUPABASE_URL
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const authConfigured=Boolean(url&&key&&isPublicSupabaseKey(key))
export const supabase=authConfigured?createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null
setTokenProvider(async(owner)=>{if(!supabase)return null;const {data}=await supabase.auth.getSession();if(owner&&data.session?.user.id!==owner)throw new Error('ログイン状態が変わりました。');return data.session?.access_token??null})
