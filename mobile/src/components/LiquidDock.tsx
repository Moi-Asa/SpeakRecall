import {useEffect,useRef,useState} from 'react';
import {Animated,Keyboard,Pressable,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAppearance} from './Appearance';
import {GlassSurface} from './GlassSurface';
import {designTokens as tokens} from '../../../shared/designTokens';
import {dockIndex} from '../../../shared/glassInteraction';

export function LiquidDock({items,selected,label}:{items:{id:string;label:string;onSelect:()=>void}[];selected:number;label:string}){
 const {reduceMotion}=useAppearance(),insets=useSafeAreaInsets(),[width,setWidth]=useState(0),[keyboard,setKeyboard]=useState(false),[focus,setFocus]=useState(-1);
 const x=useRef(new Animated.Value(0)).current,stretch=useRef(new Animated.Value(1)).current,index=dockIndex(selected,items.length),unit=Math.max(0,(width-10)/Math.max(1,items.length));
 useEffect(()=>{const show=Keyboard.addListener('keyboardDidShow',()=>setKeyboard(true)),hide=Keyboard.addListener('keyboardDidHide',()=>setKeyboard(false));return()=>{show.remove();hide.remove()}},[]);
 useEffect(()=>{
  x.stopAnimation();stretch.stopAnimation();stretch.setValue(1);
  if(reduceMotion||keyboard)x.setValue(index*unit);
  else {Animated.spring(x,{toValue:index*unit,...tokens.motion.dockSpring,overshootClamping:true,useNativeDriver:true}).start();Animated.sequence([Animated.timing(stretch,{toValue:1.025,duration:tokens.motion.stretchOut,useNativeDriver:true}),Animated.timing(stretch,{toValue:1,duration:tokens.motion.stretchBack,useNativeDriver:true})]).start()}
  return()=>{x.stopAnimation();stretch.stopAnimation()};
 },[index,unit,reduceMotion,keyboard,x,stretch]);
 if(keyboard)return null;
 return <View style={[styles.outer,{paddingBottom:Math.max(insets.bottom,tokens.safeArea.dockGap)}]} accessibilityLabel={label} role="tablist">
  <GlassSurface style={styles.surface}><View style={styles.row} onLayout={event=>setWidth(event.nativeEvent.layout.width)}>
   <Animated.View pointerEvents="none" accessible={false} aria-hidden style={[styles.highlight,{width:unit,transform:[{translateX:x},{scaleX:stretch}]}]}/>
   {items.map((item,i)=><Pressable key={item.id} accessibilityRole="tab" aria-selected={i===index} accessibilityLabel={item.label} accessibilityState={{selected:i===index}} onPress={item.onSelect} onFocus={()=>setFocus(i)} onBlur={()=>setFocus(-1)} style={({pressed})=>[styles.item,focus===i&&styles.focus,pressed&&styles.pressed]}><Text style={[styles.label,i===index&&styles.selected]}>{item.label}</Text></Pressable>)}
  </View></GlassSurface>
 </View>;
}
const styles=StyleSheet.create({outer:{paddingTop:10,paddingHorizontal:16,backgroundColor:tokens.colors.background},surface:{borderRadius:tokens.radius.pill,width:'100%',maxWidth:560,alignSelf:'center',overflow:'hidden'},row:{flexDirection:'row',padding:5,minHeight:64},highlight:{position:'absolute',left:5,top:5,bottom:5,borderRadius:tokens.radius.pill,backgroundColor:tokens.colors.text},item:{flex:1,minHeight:52,minWidth:44,alignItems:'center',justifyContent:'center',padding:4,borderWidth:2,borderColor:'transparent',borderRadius:tokens.radius.pill},focus:{borderColor:tokens.colors.focus},pressed:{opacity:.7},label:{...tokens.type.caption,color:tokens.colors.muted,textAlign:'center'},selected:{color:tokens.colors.background}});
