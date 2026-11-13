import {AuthClient} from '@supabase/supabase-js'
import sdk from '@supabase/supabase-js/package.json' with {type:'json'}
type Options=NonNullable<ConstructorParameters<typeof AuthClient>[0]>

// Same AuthClient and browser options used by createClient. This app uses its
// own HTTP API for cards and never uses the SDK's DB, Storage or Realtime clients.
export function createBrowserAuth(url:string,key:string,options:Pick<Options,'fetch'|'storage'|'skipAutoInitialize'>={}){
 const base=new URL(url.endsWith('/')?url:url+'/')
 return {auth:new AuthClient({
  url:new URL('auth/v1',base).href,
  storageKey:`sb-${base.hostname.split('.')[0]}-auth-token`,
  headers:{Authorization:`Bearer ${key}`,apikey:key,'X-Client-Info':`supabase-js/${sdk.version}; runtime=web`},
  autoRefreshToken:true,persistSession:true,detectSessionInUrl:true,flowType:'implicit',hasCustomAuthorizationHeader:false,
  ...options,
 })}
}
