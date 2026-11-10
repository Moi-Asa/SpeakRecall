import {uiText as t,useUiLanguage} from "../../lib/uiLanguage";
import {useEffect,useState} from 'react'
import {Text,View,Pressable} from 'react-native'
import {useURL} from 'expo-linking'
import {router} from 'expo-router'
import {completeGoogleLogin} from '../../lib/googleLogin'
export default function Callback(){
 useUiLanguage();
 const url=useURL(),[error,setError]=useState('')
 useEffect(()=>{if(!url)return;let alive=true;void completeGoogleLogin(url).then(()=>{if(alive)router.replace('/')}).catch(()=>{if(alive)setError('ログインを完了できませんでした。もう一度お試しください。')});return()=>{alive=false}},[url])
 return <View style={{flex:1,justifyContent:'center',padding:24,gap:24}}><Text style={{color:'#fff'}} accessibilityRole={error?'alert':'text'}>{error||t("認証を確認中…")}</Text>{error&&<Pressable accessibilityRole="button" onPress={()=>router.replace('/')} style={{padding:16}}><Text style={{color:'#fff'}}>{t("ログイン画面へ戻る")}</Text></Pressable>}</View>
}
