import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {ReactNode,ComponentRef} from 'react';
import {Animated,Modal,PanResponder,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GlassSurface} from './GlassSurface';
import {useAppearance} from './Appearance';
import {designTokens as tokens} from '../../../shared/designTokens';
import {dismissSheet} from '../../../shared/glassInteraction';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';

export function GlassSheet({visible,title,onClose,children,dismissible=true}:{visible:boolean;title:string;onClose:()=>void;children:ReactNode;dismissible?:boolean;half?:boolean}){
 useUiLanguage();const {reduceMotion}=useAppearance(),opacity=useRef(new Animated.Value(1)).current,close=useRef<ComponentRef<typeof Pressable>|null>(null),y=useRef(new Animated.Value(0)).current,[focused,setFocused]=useState(false);
 const backdrop=useRef<{x:number;y:number}|null>(null);
 const current=useRef({onClose,dismissible,reduceMotion});
 useLayoutEffect(()=>{current.current={onClose,dismissible,reduceMotion}},[onClose,dismissible,reduceMotion]);
 useLayoutEffect(()=>{if(visible)close.current?.focus()},[visible,title]);
 const gesture=useMemo(()=>PanResponder.create({
  onStartShouldSetPanResponder:()=>current.current.dismissible,
  onMoveShouldSetPanResponder:(_,g)=>current.current.dismissible&&g.dy>8&&g.dy>Math.abs(g.dx)*1.4,
  onPanResponderGrant:event=>{event.preventDefault();y.stopAnimation()},onPanResponderMove:(_,g)=>y.setValue(Math.max(0,g.dy)),
  onPanResponderRelease:(_,g)=>{if(current.current.dismissible&&dismissSheet(g.dx,g.dy,g.vy))current.current.onClose();if(current.current.reduceMotion)y.setValue(0);else Animated.spring(y,{toValue:0,...tokens.motion.spring,overshootClamping:true,useNativeDriver:true}).start()},
  onPanResponderTerminate:()=>y.setValue(0),
 }),[y]);
 useEffect(()=>{y.stopAnimation();y.setValue(0);opacity.stopAnimation();opacity.setValue(visible&&!reduceMotion?0:1);if(visible&&!reduceMotion)Animated.timing(opacity,{toValue:1,duration:tokens.motion.enter,useNativeDriver:true}).start();return()=>{y.stopAnimation();opacity.stopAnimation()}},[visible,reduceMotion,y,opacity]);
 return <Modal visible={visible} transparent animationType="none" accessibilityLabel={t(title)} onShow={()=>close.current?.focus()} onRequestClose={()=>{if(dismissible)onClose()}}>
  <View style={styles.overlay}>
   <View style={StyleSheet.absoluteFill} accessible={false} aria-hidden onStartShouldSetResponder={()=>dismissible} onResponderGrant={event=>{backdrop.current={x:event.nativeEvent.pageX,y:event.nativeEvent.pageY}}} onResponderRelease={event=>{const start=backdrop.current;backdrop.current=null;if(dismissible&&start&&Math.hypot(event.nativeEvent.pageX-start.x,event.nativeEvent.pageY-start.y)<10)onClose()}} onResponderTerminate={()=>{backdrop.current=null}}/>
   <Animated.View style={[styles.panel,{opacity,transform:[{translateY:y}]}]} accessibilityViewIsModal onAccessibilityEscape={()=>{if(dismissible)onClose()}}>
    <GlassSurface style={styles.surface}>
     <View {...gesture.panHandlers} style={styles.header}><View style={styles.handle} accessible={false}/><View style={styles.titleRow}><Text accessibilityRole="header" style={styles.title}>{t(title)}</Text><Pressable ref={close} accessibilityRole="button" accessibilityLabel={t('閉じる')} disabled={!dismissible} onPress={onClose} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} style={[styles.close,focused&&styles.focus]}><Text style={styles.note}>{t('閉じる')}</Text></Pressable></View></View>
     <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content}><SafeAreaView edges={['bottom']} style={{gap:16}}>{children}</SafeAreaView></ScrollView>
    </GlassSurface>
   </Animated.View>
  </View>
 </Modal>;
}
const styles=StyleSheet.create({
 overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#000a'},panel:{maxHeight:'90%',width:'100%',maxWidth:700,alignSelf:'center'},surface:{borderTopLeftRadius:tokens.radius.sheet,borderTopRightRadius:tokens.radius.sheet,overflow:'hidden',flexShrink:1},
 header:{paddingHorizontal:20,paddingTop:12,userSelect:'none'},handle:{alignSelf:'center',width:36,height:4,borderRadius:2,backgroundColor:tokens.colors.muted,marginBottom:8},titleRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},title:{...tokens.type.section,color:tokens.colors.text,flex:1},
 close:{minWidth:60,minHeight:44,borderWidth:2,borderColor:'transparent',borderRadius:8,justifyContent:'center',alignItems:'center'},focus:{borderColor:tokens.colors.focus},note:{...tokens.type.caption,color:tokens.colors.muted},content:{padding:20},
});
