// iOS only: imported from AppleLoginButton.ios.tsx.
import * as AppleAuthentication from 'expo-apple-authentication'
import * as Crypto from 'expo-crypto'
import {appleLoginMessage} from '../../../shared/appleLogin.ts'
import {isExpoGo,supabase} from './supabase'

/** Expo Go signs with its own bundle ID, so its tokens are not accepted. */
export async function appleLoginAvailable(){
 if(isExpoGo||!supabase)return false
 try{return await AppleAuthentication.isAvailableAsync()}catch{return false}
}
export async function appleLogin(){
 if(!supabase)throw new Error('公開設定を確認してください。')
 const nonce=Crypto.randomUUID()+Crypto.randomUUID(),state=Crypto.randomUUID()
 let credential:AppleAuthentication.AppleAuthenticationCredential
 try{
  credential=await AppleAuthentication.signInAsync({
   requestedScopes:[AppleAuthentication.AppleAuthenticationScope.EMAIL],state,
   nonce:await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,nonce),
  })
 }catch(cause){
  if((cause as {code?:string}|null)?.code==='ERR_REQUEST_CANCELED')return
  throw new Error('Appleログインを開始できませんでした。')
 }
 if(!credential.identityToken||credential.state!==state)throw new Error('Appleの認証情報を確認できませんでした。')
 const {error}=await supabase.auth.signInWithIdToken({provider:'apple',token:credential.identityToken,nonce})
 if(error)throw new Error(appleLoginMessage(error.code))
}
