import {Pressable,Text,View} from 'react-native';
import {useUiLanguage} from '../lib/uiLanguage';
import {ui,colors,control,radius} from './ui';
export default function LanguagePicker(){
 const {language,setLanguage}=useUiLanguage();
 return <View style={{gap:8,marginVertical:12}}><Text style={ui.note}>Language / 言語</Text>
  <View style={{flexDirection:'row',gap:8}}>{(['ja','en'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:language===value}} onPress={()=>setLanguage(value)} style={({pressed})=>({flex:1,minHeight:control.minimum,padding:12,borderWidth:1,borderColor:language===value?colors.text:colors.border,borderRadius:radius.input,backgroundColor:pressed?colors.pressed:colors.input})}><Text style={{color:colors.text,textAlign:'center'}}>{value==='ja'?'日本語':'English'}</Text></Pressable>)}</View>
 </View>
}
