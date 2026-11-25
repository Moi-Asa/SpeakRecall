import {useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,Easing,Platform,StyleSheet,View,useWindowDimensions} from 'react-native';
import type {StyleProp,TextStyle} from 'react-native';
import {SHIMMER_MS,THINKING_DELAY_MS,THINKING_GRID,THINKING_LOOP_MS,shimmerStops,thinkingCell,thinkingLevels,thinkingPitch,thinkingTimes} from '../../../shared/thinking';
import {designTokens as tokens} from '../../../shared/designTokens';
import {useAppearance} from './Appearance';

/** Used only while AI is working, so the pattern keeps that meaning. */
function useLoop(duration:number,still:boolean){
 const value=useRef(new Animated.Value(0)).current;
 useEffect(()=>{
  value.setValue(0);
  if(still)return;
  const loop=Animated.loop(Animated.timing(value,{toValue:1,duration,easing:Easing.linear,useNativeDriver:Platform.OS!=='web'}));loop.start();
  return()=>loop.stop();
 },[value,duration,still]);
 return value;
}
/** True once the wait is long enough to show. */
export function useThinking(active:boolean){
 const [shown,setShown]=useState(false);
 useEffect(()=>{
  if(!active){setShown(false);return}
  const timer=setTimeout(()=>setShown(true),THINKING_DELAY_MS);
  return()=>clearTimeout(timer);
 },[active]);
 return active&&shown;
}
export function ThinkingDots({size}:{size:number}){
 const {reduceMotion}=useAppearance(),loop=useLoop(THINKING_LOOP_MS,reduceMotion),side=size*thinkingCell,pitch=size*thinkingPitch;
 return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={{width:size,height:size}}>
  {thinkingLevels.map((levels,index)=>{
   const place={left:index%THINKING_GRID*pitch,top:Math.floor(index/THINKING_GRID)*pitch,width:side,height:side,borderRadius:side*.24};
   return <View key={index} style={[styles.cell,place]}>{levels.some(Boolean)&&<Animated.View style={[styles.lit,{borderRadius:side*.24,opacity:reduceMotion?levels[0]:loop.interpolate({inputRange:thinkingTimes,outputRange:levels})}]}/>}</View>;
  })}
 </View>;
}
/** The words stay where they are; only their brightness changes. Read as one phrase. */
export function ThinkingText({children,style}:{children:string;style?:StyleProp<TextStyle>}){
 const {reduceMotion}=useAppearance(),loop=useLoop(SHIMMER_MS,reduceMotion),letters=Array.from(children);
 return <View accessible accessibilityRole="text" accessibilityLabel={children} accessibilityLiveRegion="polite" style={styles.text}>
  {letters.map((letter,index)=>{
   const {times,levels}=shimmerStops(index,letters.length);
   return <Animated.Text key={`${index}-${letter}`} accessible={false} aria-hidden style={[style,{color:tokens.colors.text,opacity:reduceMotion?1:loop.interpolate({inputRange:times,outputRange:levels})}]}>{letter===' '?' ':letter}</Animated.Text>;
  })}
 </View>;
}
/** Takes the place of the button that asked the AI. It is dark, because there is nothing to touch. */
export function ThinkingCapsule({label}:{label:string}){
 const compact=useWindowDimensions().height<650;
 useEffect(()=>{AccessibilityInfo.announceForAccessibility(label)},[label]);
 return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{busy:true}} style={[styles.capsule,compact&&styles.compact]}>
  <ThinkingDots size={24}/><ThinkingText style={styles.label}>{label}</ThinkingText>
 </View>;
}
const styles=StyleSheet.create({
 cell:{position:'absolute',backgroundColor:tokens.colors.border},
 lit:{...StyleSheet.absoluteFill,backgroundColor:tokens.colors.text,shadowColor:tokens.colors.text,shadowOpacity:.9,shadowRadius:3,shadowOffset:{width:0,height:0}},
 text:{flexDirection:'row',justifyContent:'center',flexShrink:1},
 capsule:{minHeight:60,borderRadius:tokens.radius.pill,borderWidth:1,borderColor:tokens.colors.border,backgroundColor:tokens.colors.input,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:12,paddingHorizontal:16},
 compact:{minHeight:52},
 label:{...tokens.type.button,fontWeight:'600'},
});
