import {useEffect,useMemo,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {Animated,Easing,PanResponder,Platform,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {SymbolView} from 'expo-symbols';
import {designTokens as tokens} from '../../../shared/designTokens';
import {useAppearance} from './Appearance';
import {colors} from './ui';
import {guideRef} from '../lib/guide';

const SWIPE=44;
/** The one white plane on the question: tap it, or swipe it away, to uncover the answer. */
export function AnswerCover({label,onReveal,disabled}:{label:string;onReveal:()=>void;disabled:boolean}){
 const compact=useWindowDimensions().height<650,[focused,setFocused]=useState(false);
 const reveal=useRef(onReveal),inactive=useRef(disabled);
 reveal.current=onReveal;inactive.current=disabled;
 const pan=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponder:(_,g)=>!inactive.current&&Math.max(Math.abs(g.dx),Math.abs(g.dy))>10,
  onPanResponderRelease:(_,g)=>{if(!inactive.current&&Math.max(Math.abs(g.dx),Math.abs(g.dy))>=SWIPE)reveal.current()},
 }),[]);
 return <View ref={guideRef.answer} collapsable={false} {...pan.panHandlers}>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onReveal}
   onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
   style={({pressed})=>[styles.cover,compact&&styles.compact,pressed&&styles.pressed,focused&&styles.focused,disabled&&styles.disabled]}>
   {Platform.OS==='ios'&&<SymbolView name="eye" size={22} tintColor={colors.background}/>}
   <Text style={styles.label}>{label}</Text>
  </Pressable>
 </View>;
}

/** Continues the cover's movement: the same white plane slides off the answer. */
export function AnswerReveal({children}:{children:ReactNode}){
 const {reduceMotion}=useAppearance(),value=useRef(new Animated.Value(reduceMotion?1:0)).current;
 const [width,setWidth]=useState(0),[done,setDone]=useState(reduceMotion);
 useEffect(()=>{
  if(reduceMotion){value.setValue(1);setDone(true);return}
  if(!width)return;
  const run=Animated.timing(value,{toValue:1,duration:tokens.motion.wipe,easing:Easing.bezier(.2,.8,.2,1),useNativeDriver:true});
  run.start(({finished})=>{if(finished)setDone(true)});
  return()=>run.stop();
 },[reduceMotion,value,width]);
 return <View style={styles.reveal} onLayout={event=>setWidth(event.nativeEvent.layout.width)}>
  {children}
  {!done&&<Animated.View pointerEvents="none" accessible={false} aria-hidden style={[StyleSheet.absoluteFill,styles.wipe,{transform:[{translateX:value.interpolate({inputRange:[0,1],outputRange:[0,width||1000]})}]}]}/>}
 </View>;
}
const styles=StyleSheet.create({
 cover:{minHeight:128,borderRadius:28,backgroundColor:colors.text,alignItems:'center',justifyContent:'center',gap:8,borderWidth:3,borderColor:colors.text},
 compact:{minHeight:76},
 pressed:{backgroundColor:colors.primaryPressed},
 focused:{borderColor:colors.controlBorder},
 disabled:{opacity:.45},
 label:{fontSize:17,lineHeight:24,fontWeight:'600',color:colors.background},
 reveal:{overflow:'hidden',paddingBottom:2},
 wipe:{backgroundColor:colors.text,borderRadius:20},
});
