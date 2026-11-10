import {Platform} from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import {MOBILE_AUTH_CALLBACK,mobileCallbackCode} from '../../../shared/publicConfig.ts'
import {isExpoGo,supabase} from './supabase'
WebBrowser.maybeCompleteAuthSession()
let exchanged:{code:string;promise:Promise<void>}|null=null
export function completeGoogleLogin(url:string){
 let code:string|null
 try{code=mobileCallbackCode(url)}catch{return Promise.reject(new Error('認証がキャンセルされたか、許可されませんでした。'))}
 if(!code)return Promise.reject(new Error('認証の戻り先を確認できませんでした。'))
 const params=new URL(url).searchParams,flowId=params.get('sb_flow_id')
 if(params.getAll('sb_flow_id').length>1||(flowId&&!/^[a-zA-Z0-9_-]{8,64}$/.test(flowId)))return Promise.reject(new Error('認証情報を確認できませんでした。'))
 if(exchanged?.code===code)return exchanged.promise
 const promise=(async()=>{
  if(!supabase)throw new Error('公開設定を確認してください。')
  const {error}=await supabase.auth.exchangeCodeForSession(code,flowId?{flowId}:undefined)
  if(error)throw new Error('認証を完了できませんでした。Googleログインをやり直してください。')
 })()
 exchanged={code,promise};return promise
}
export async function googleLogin(){
 if(isExpoGo||Platform.OS==='web')throw new Error('GoogleログインはiOS開発ビルドで確認してください。')
 if(!supabase)throw new Error('公開設定を確認してください。')
 const {data,error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:MOBILE_AUTH_CALLBACK,skipBrowserRedirect:true,queryParams:{prompt:'select_account'}}})
 if(error||!data.url)throw new Error('Googleログインを開始できませんでした。')
 const authorize=new URL(data.url)
 if(authorize.searchParams.get('code_challenge_method')?.toLowerCase()!=='s256')throw new Error('安全な認証を開始できませんでした。')
 const result=await WebBrowser.openAuthSessionAsync(data.url,MOBILE_AUTH_CALLBACK)
 if(result.type==='success')await completeGoogleLogin(result.url)
}
