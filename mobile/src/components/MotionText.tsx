import {useEffect,useRef} from 'react';
import type {ReactNode} from 'react';
import {Animated,StyleSheet} from 'react-native';
import {useAppearance} from './Appearance';
import {designTokens} from '../../../shared/designTokens';

export function MotionText({children,transitionKey,live=false}:{children:ReactNode;transitionKey?:string|number;live?:boolean}){
 const {reduceMotion}=useAppearance(),value=useRef(new Animated.Value(1)).current;
 useEffect(()=>{
  value.stopAnimation();value.setValue(reduceMotion?1:0);
  if(!reduceMotion)Animated.timing(value,{toValue:1,duration:designTokens.motion.enter,useNativeDriver:true}).start();
  return()=>value.stopAnimation();
 },[reduceMotion,value,transitionKey]);
 return <Animated.View accessibilityLiveRegion={live?'polite':undefined} style={{opacity:value,transform:[{translateY:value.interpolate({inputRange:[0,1],outputRange:[designTokens.motion.offset,0]})}]}}>{children}</Animated.View>;
}
export function AmbientResponse({signal}:{signal:number}){
 const {reduceMotion}=useAppearance(),value=useRef(new Animated.Value(1)).current;
 useEffect(()=>{
  value.stopAnimation();value.setValue(1);
  if(signal&&!reduceMotion){value.setValue(0);Animated.timing(value,{toValue:1,duration:designTokens.motion.ambient,useNativeDriver:true}).start()}
  return()=>value.stopAnimation();
 },[signal,reduceMotion,value]);
 return <Animated.View pointerEvents="none" accessible={false} aria-hidden style={[styles.ambient,{opacity:value.interpolate({inputRange:[0,.25,1],outputRange:[0,.07,0]}),transform:[{scale:value.interpolate({inputRange:[0,1],outputRange:[.7,1.2]})}]}]}/>;
}
const styles=StyleSheet.create({ambient:{position:'absolute',bottom:0,alignSelf:'center',width:280,height:160,borderRadius:140,backgroundColor:designTokens.colors.text}});
