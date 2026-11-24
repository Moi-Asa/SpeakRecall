import {useState} from 'react';
import type {SFSymbol} from 'expo-symbols';
import {ActivityIndicator,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {GlassSurface} from './GlassSurface';
import {designTokens as tokens} from '../../../shared/designTokens';
import {useAppearance} from './Appearance';

export function GlassButton({label,description,onPress,disabled=false,loading=false,primary=false,error,fallback,iconOnly=false}:{symbol?:SFSymbol;fallback?:string;iconOnly?:boolean;label:string;description?:string;onPress:()=>void;disabled?:boolean;loading?:boolean;primary?:boolean;error?:string}){
 const compact=useWindowDimensions().height<650;
 const {reduceMotion}=useAppearance(),[focused,setFocused]=useState(false),[light,setLight]=useState({x:0,y:0});
 const content=<Pressable aria-busy={loading} aria-disabled={disabled||loading} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={description} accessibilityState={{disabled:disabled||loading,busy:loading}}
  disabled={disabled||loading} onPress={onPress} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
  onPressIn={event=>setLight({x:event.nativeEvent.locationX,y:event.nativeEvent.locationY})}
  style={({pressed})=>[styles.button,compact&&{minHeight:52,paddingVertical:6},description&&{minHeight:compact?72:64},primary&&styles.primary,error&&styles.error,focused&&styles.focused,(disabled||loading)&&styles.disabled,pressed&&styles.pressed,pressed&&!reduceMotion&&{transform:[{scale:tokens.motion.pressScale}]}]}>
  {({pressed})=><>{pressed&&<View pointerEvents="none" style={[styles.reflection,{left:light.x-36,top:light.y-36}]}/>}<View style={{flexDirection:'row',alignItems:'center',gap:8}}>{loading&&(reduceMotion?<Text style={[styles.label,primary&&styles.dark]}>…</Text>:<ActivityIndicator color={primary?tokens.colors.background:tokens.colors.text}/>)}{!loading&&!!fallback&&<Text aria-hidden style={[styles.label,primary&&styles.dark]}>{fallback}</Text>}{!iconOnly&&<Text style={[styles.label,primary&&styles.dark]}>{label}</Text>}</View>{description&&<Text style={[styles.description,primary&&styles.dark]}>{description}</Text>}</>}
 </Pressable>;
 return <View><GlassSurface enabled={!primary} style={styles.shell}>{content}</GlassSurface>{error&&<Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>}</View>;
}
const styles=StyleSheet.create({
 shell:{borderRadius:tokens.radius.pill,overflow:'hidden'},
 button:{minHeight:60,borderRadius:tokens.radius.pill,borderWidth:2,borderColor:tokens.glass.border,paddingHorizontal:16,paddingVertical:10,alignItems:'center',justifyContent:'center',gap:2},
 primary:{backgroundColor:tokens.colors.text,borderColor:tokens.colors.text},pressed:{opacity:.86},disabled:{opacity:.45},
 focused:{borderColor:tokens.colors.focus},error:{borderColor:tokens.colors.error},errorText:{color:tokens.colors.error,...tokens.type.caption,marginTop:4},
 label:{...tokens.type.button,color:tokens.colors.text,fontWeight:'600'},description:{fontSize:12,lineHeight:16,color:tokens.colors.muted},dark:{color:tokens.colors.background},
 reflection:{position:'absolute',width:72,height:72,borderRadius:36,backgroundColor:tokens.glass.highlight},
});
