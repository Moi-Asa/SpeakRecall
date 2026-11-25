import {Alert,Linking,Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {aiConsentKey,aiConsentText,createAiConsent} from '../../../shared/aiConsent';
import {uiText as t} from './uiLanguage';

/** The system alert appears above sheets, where a second sheet could not open. */
function ask():Promise<boolean>{
 const title=t(aiConsentText.title),message=`${t(aiConsentText.body)}\n\n${t(aiConsentText.note)}`;
 if(Platform.OS==='web')return Promise.resolve(window.confirm(`${title}\n\n${message}`));
 return new Promise(resolve=>Alert.alert(title,message,[
  {text:t(aiConsentText.decline),style:'cancel',onPress:()=>resolve(false)},
  {text:t('プライバシーポリシー'),onPress:()=>{resolve(false);void Linking.openURL('https://speakrecall.onrender.com/about/privacy.html')}},
  {text:t(aiConsentText.agree),onPress:()=>resolve(true)},
 ],{cancelable:false}));
}
export const aiConsent=createAiConsent({
 read:owner=>AsyncStorage.getItem(aiConsentKey(owner)),
 write:(owner,value)=>AsyncStorage.setItem(aiConsentKey(owner),value),
 remove:owner=>AsyncStorage.removeItem(aiConsentKey(owner)),
},ask);
