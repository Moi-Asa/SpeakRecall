import {designTokens as tokens} from '../../../shared/designTokens';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,PanResponder,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import type {ReactNode} from 'react';
import {DELETE_REVEAL,horizontalIntent,snapSwipe,swipeOffset} from '../../../shared/swipeDeletion';
import {useAppearance} from './Appearance';
import {colors,control,ui} from './ui';
import {uiText as t} from '../lib/uiLanguage';

export function SwipePhraseRow({children,open,enabled,onOpen,onDelete,onSwipeStart,label}:{children:ReactNode;open:boolean;enabled:boolean;onOpen:(open:boolean)=>void;onDelete:()=>void;onSwipeStart:()=>void;label:string}){
 const {reduceMotion}=useAppearance(),x=useRef(new Animated.Value(0)).current;
 const value=useRef(0),start=useRef(0),targetValue=useRef(0),current=useRef({enabled,reduceMotion,onOpen,onSwipeStart});
 const [focused,setFocused]=useState(false);current.current={enabled,reduceMotion,onOpen,onSwipeStart};
 const settle=(target:number)=>{
  targetValue.current=target;
  x.stopAnimation();
  if(current.current.reduceMotion)x.setValue(target);
  else Animated.spring(x,{toValue:target,...tokens.motion.swipeSpring,overshootClamping:true,useNativeDriver:Platform.OS!=='web'}).start();
 };
 const gesture=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponder:(_,g)=>current.current.enabled&&g.numberActiveTouches===1&&horizontalIntent(g.dx,g.dy),
  onPanResponderGrant:()=>{current.current.onSwipeStart();x.stopAnimation();start.current=value.current},
  onPanResponderMove:(_,g)=>x.setValue(swipeOffset(start.current+g.dx)),
  onPanResponderRelease:(_,g)=>{const target=snapSwipe(swipeOffset(start.current+g.dx),g.vx);current.current.onOpen(target!==0);settle(target)},
  onPanResponderTerminate:()=>{current.current.onOpen(false);settle(0)},
  onPanResponderTerminationRequest:()=>true,
 }),[x]);
 useEffect(()=>{const id=x.addListener(v=>{value.current=v.value});return()=>{x.removeListener(id);x.stopAnimation()}},[x]);
 useEffect(()=>{const target=open&&enabled?-DELETE_REVEAL:0;if(targetValue.current!==target)settle(target);else if(reduceMotion){x.stopAnimation();x.setValue(target)}},[open,enabled,reduceMotion,x]);
 return <View style={styles.shell}>
  <View style={styles.behind} aria-hidden={!open} accessibilityElementsHidden={!open} importantForAccessibility={open?'auto':'no-hide-descendants'}>
   <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!open||!enabled} onPress={onDelete}
    onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} style={({pressed})=>[styles.remove,pressed&&styles.pressed,focused&&ui.focused]}><Text style={styles.removeText}>{t('削除する')}</Text></Pressable>
  </View>
  <Animated.View {...gesture.panHandlers} style={[styles.front,{transform:[{translateX:x}]}]}>{children}</Animated.View>
 </View>;
}
const styles=StyleSheet.create({
 shell:{overflow:'hidden',borderBottomWidth:1,borderColor:colors.border},
 behind:{position:'absolute',right:0,top:0,bottom:0,width:DELETE_REVEAL},
 remove:{flex:1,minHeight:control.minimum,alignItems:'center',justifyContent:'center',backgroundColor:colors.errorSurface},
 pressed:{backgroundColor:colors.pressed},removeText:{color:colors.bad,fontSize:14,fontWeight:'600'},
 front:{flexDirection:'row',minHeight:60,backgroundColor:colors.background},
});
