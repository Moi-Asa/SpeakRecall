import type {SupabaseClient} from '@supabase/supabase-js'
type Auth=SupabaseClient['auth']

export function oauthCallbackMessage(url:string):string{
 const parsed=new URL(url)
 const query=new URLSearchParams(parsed.search),hash=new URLSearchParams(parsed.hash.slice(1))
 const code=query.get('error_code')??hash.get('error_code')??query.get('error')??hash.get('error')
 if(!code)return ''
 if(['signup_disabled','user_not_found'].includes(code))return 'このアカウントの登録・招待を確認できませんでした。招待済みのメールアドレスでログインしてください。'
 if(code==='access_denied')return 'ログインがキャンセルされたか、認証を許可されませんでした。もう一度お試しください。'
 return '認証を完了できませんでした。戻り先URLとアカウントの設定を確認して、もう一度ログインしてください。'
}

export async function googleLogin(auth:Pick<Auth,'signInWithOAuth'>,origin:string){
 try{
  const {error}=await auth.signInWithOAuth({provider:'google',options:{redirectTo:origin,queryParams:{prompt:'select_account'}}})
  if(error)throw new Error()
 }catch{throw new Error('Googleログインを開始できませんでした。接続とGoogle認証の設定を確認して、もう一度お試しください。')}
}

export async function appleLogin(auth:Pick<Auth,'signInWithOAuth'>,origin:string){
 try{
  const {error}=await auth.signInWithOAuth({provider:'apple',options:{redirectTo:origin,scopes:'email'}})
  if(error)throw new Error()
 }catch{throw new Error('Appleログインを開始できませんでした。接続とApple認証の設定を確認して、もう一度お試しください。')}
}

export function watchSession(auth:Pick<Auth,'getSession'|'onAuthStateChange'>,onUser:(id:string|null)=>void,onError:()=>void){
 let active=true,version=0
 let previous:string|null|undefined
 function apply(id:string|null){if(active&&previous!==id){previous=id;onUser(id)}}
 const {data}=auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_IN'||event==='SIGNED_OUT'||event==='INITIAL_SESSION'){
   version++;apply(session?.user.id??null)
  }
 })
 const initialVersion=version
 void auth.getSession().then(({data,error})=>{
  if(!active||initialVersion!==version)return
  if(error){apply(null);onError();return}
  apply(data.session?.user.id??null)
 }).catch(()=>{if(active&&initialVersion===version){apply(null);onError()}})
 return()=>{active=false;data.subscription.unsubscribe()}
}
