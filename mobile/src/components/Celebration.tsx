import {useEffect,useMemo,useRef,useSyncExternalStore} from 'react';
import type {ComponentRef} from 'react';
import {Animated,Easing,StyleSheet,View,useWindowDimensions} from 'react-native';
import {edgePhases,glints,ring,waves} from '../../../shared/celebration';
import {designTokens as tokens} from '../../../shared/designTokens';
import {AnimatedSymbol} from './AnimatedSymbol';
import {useAppearance} from './Appearance';
import {LightEdge,LightFlash,LightRing} from './LightRing';

const hidden={pointerEvents:'none',accessible:false,'aria-hidden':true,accessibilityElementsHidden:true,importantForAccessibility:'no-hide-descendants'} as const;
/** One native-driven run per mount. With Reduce Motion it simply rests at the end. */
function useRun(duration:number,reduceMotion:boolean,easing=Easing.linear){
 const value=useRef(new Animated.Value(reduceMotion?1:0)).current;
 useEffect(()=>{
  value.setValue(reduceMotion?1:0);
  if(reduceMotion)return;
  const run=Animated.timing(value,{toValue:1,duration,easing,useNativeDriver:true});run.start();
  return()=>run.stop();
 },[value,duration,reduceMotion,easing]);
 return value;
}
/** The burst crosses the header and the tab bar, so the app frame draws it around the ring's place on screen. */
type Burst={x:number;y:number;size:number};
let burst:Burst|null=null;const watchers=new Set<()=>void>();
const setBurst=(value:Burst|null)=>{burst=value;watchers.forEach(notify=>notify())};
const watch=(notify:()=>void)=>{watchers.add(notify);return()=>{watchers.delete(notify)}};
const currentBurst=()=>burst;
let runs=0;
/** Mounted once, above everything in the app frame. */
export function CelebrationLayer(){
 const current=useSyncExternalStore(watch,currentBurst,currentBurst),{reduceMotion}=useAppearance();
 const run=useMemo(()=>current?++runs:0,[current]);
 return current&&!reduceMotion?<View {...hidden} key={run} style={styles.layer}><Flight {...current}/><EdgeLight/></View>:null;
}
const out=Easing.out(Easing.cubic);
function Flight({x,y,size}:Burst){
 const bloom=useRun(tokens.motion.bloom,false),diameter=ring.diameter*size;
 return <>
  {waves.map((wave,index)=><Animated.View key={`wave-${index}`} style={[styles.wave,{left:x-diameter/2,top:y-diameter/2,width:diameter,height:diameter,borderRadius:diameter/2,borderColor:tokens.celebration[index+1],
   opacity:bloom.interpolate({inputRange:[0,wave.start,wave.start+.02,wave.end],outputRange:[0,0,.8,0],extrapolate:'clamp'}),transform:[{scale:bloom.interpolate({inputRange:[wave.start,wave.end],outputRange:[.9,wave.to],easing:out,extrapolate:'clamp'})}]}]}/>)}
  {glints.map((glint,index)=>{
   const inputRange=[glint.start,glint.end],width=Math.max(1.5,glint.size*size),height=width*glint.length;
   return <Animated.View key={index} style={{position:'absolute',left:x-width/2,top:y-height/2,width,height,borderRadius:width/2,backgroundColor:glint.color,
    opacity:bloom.interpolate({inputRange:[0,glint.start,glint.start+.03,glint.end-.15,glint.end],outputRange:[0,0,1,.8,0],extrapolate:'clamp'}),transform:[
     {rotate:bloom.interpolate({inputRange,outputRange:[`${glint.angle}deg`,`${glint.angle+glint.twist}deg`],easing:out,extrapolate:'clamp'})},
     {translateY:bloom.interpolate({inputRange,outputRange:[-glint.from*size,-glint.to*size],easing:out,extrapolate:'clamp'})},
     {scaleY:bloom.interpolate({inputRange,outputRange:[1.6,.4],extrapolate:'clamp'})}]}}/>;
  })}
 </>;
}
function EdgeLight(){
 const {width,height}=useWindowDimensions(),light=useRun(tokens.motion.edge,false);
 return <Animated.View style={[StyleSheet.absoluteFill,{opacity:light.interpolate({inputRange:[0,.12,.6,1],outputRange:[0,1,.75,0]})}]}>
  {edgePhases.map((colors,index)=>{
   // Each phase takes over from the last, so the colours travel around the edge.
   const steps=[0,.17,.34,.51,.68,.85,1],turn=steps.map((_,step)=>step%edgePhases.length===index?1:0);
   return <Animated.View key={index} style={[StyleSheet.absoluteFill,{opacity:light.interpolate({inputRange:steps,outputRange:turn})}]}><LightEdge colors={colors} width={width} height={height}/></Animated.View>;
  })}
 </Animated.View>;
}
const settle=Easing.out(Easing.poly(4));
/** A ring of light that ignites once and comes to rest. `burst` also sends waves, sparks and light across the screen. */
export function Celebration({size,burst:bursts}:{size:number;burst:boolean}){
 const {reduceMotion}=useAppearance(),bloom=useRun(tokens.motion.bloom,reduceMotion),spin=useRun(tokens.motion.halo,reduceMotion,settle);
 const place=useRef<ComponentRef<typeof View>>(null);
 useEffect(()=>{
  if(!bursts||reduceMotion)return;
  // After the safe areas settle, and before the first wave leaves the ring.
  const timer=setTimeout(()=>place.current?.measureInWindow((x,y,width,height)=>setBurst({x:x+width/2,y:y+height/2,size:width})),80);
  return()=>{clearTimeout(timer);setBurst(null)};
 },[bursts,reduceMotion]);
 return <View {...hidden} ref={place} collapsable={false} style={{width:size,height:size}}>
  {!reduceMotion&&<Animated.View style={[styles.center,{opacity:bloom.interpolate({inputRange:[0,.04,.16,.4],outputRange:[0,1,.8,0],extrapolate:'clamp'}),transform:[{scale:bloom.interpolate({inputRange:[0,.16,.4],outputRange:[.05,.8,1.15],extrapolate:'clamp'})}]}]}><LightFlash size={size}/></Animated.View>}
  <Animated.View style={[styles.center,{opacity:bloom.interpolate({inputRange:[.04,.16],outputRange:[0,1],extrapolate:'clamp'}),transform:[
   {scale:bloom.interpolate({inputRange:[.04,.22,.3,.38],outputRange:[.15,1.1,.97,1],easing:Easing.inOut(Easing.quad),extrapolate:'clamp'})},{rotate:spin.interpolate({inputRange:[0,1],outputRange:['-120deg','900deg']})}]}]}><LightRing size={size}/></Animated.View>
  <Animated.View style={[styles.center,{opacity:bloom.interpolate({inputRange:[.2,.28],outputRange:[0,1],extrapolate:'clamp'}),transform:[{scale:bloom.interpolate({inputRange:[.2,.3,.37],outputRange:[.4,1.14,1],extrapolate:'clamp'})}]}]}>
   <AnimatedSymbol name="checkmark" size={size*.19} weight="bold" color={tokens.colors.text} effect="draw" delay={tokens.motion.bloom*.2} fallback={<View style={{width:size*.19,height:size*.11,marginTop:-size*.035,transform:[{rotate:'-45deg'}]}}>
    <View style={[styles.stroke,{left:0,top:0,bottom:0,width:size*.024,borderRadius:size*.012}]}/><View style={[styles.stroke,{left:0,right:0,bottom:0,height:size*.024,borderRadius:size*.012}]}/>
   </View>}/>
  </Animated.View>
 </View>;
}
const styles=StyleSheet.create({
 layer:{...StyleSheet.absoluteFill,zIndex:tokens.layer.sheet,overflow:'hidden'},
 wave:{position:'absolute',borderWidth:2},
 center:{...StyleSheet.absoluteFill,alignItems:'center',justifyContent:'center'},
 stroke:{position:'absolute',backgroundColor:tokens.colors.text},
});
