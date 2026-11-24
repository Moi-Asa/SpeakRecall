import {useEffect,useState} from 'react';
import {View} from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import {appleLogin,appleLoginAvailable} from '../lib/appleLogin';
import type {AppleLoginButtonProps} from './AppleLoginButton';

/** Apple's own button: its label, logo and language must not be redrawn. */
export function AppleLoginButton({disabled,onPress}:AppleLoginButtonProps){
 const [available,setAvailable]=useState(false);
 useEffect(()=>{let alive=true;void appleLoginAvailable().then(value=>{if(alive)setAvailable(value)});return()=>{alive=false}},[]);
 if(!available)return null;
 return <View pointerEvents={disabled?'none':'auto'} style={{opacity:disabled?.45:1}}>
  <AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE} cornerRadius={24} style={{width:'100%',height:48}} onPress={()=>{if(!disabled)onPress(appleLogin)}}/>
 </View>;
}
