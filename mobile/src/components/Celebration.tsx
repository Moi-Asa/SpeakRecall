import {useEffect,useRef} from 'react';
import {Animated,Easing,StyleSheet,View,useWindowDimensions} from 'react-native';
import {papers,paperTimes,sparks} from '../../../shared/celebration';
import {designTokens as tokens} from '../../../shared/designTokens';
import {AnimatedSymbol} from './AnimatedSymbol';
import {useAppearance} from './Appearance';

const hidden={pointerEvents:'none',accessible:false,'aria-hidden':true,accessibilityElementsHidden:true,importantForAccessibility:'no-hide-descendants'} as const;
/** One native-driven run per mount. With Reduce Motion it simply rests at the end. */
function useRun(duration:number,reduceMotion:boolean){
 const value=useRef(new Animated.Value(reduceMotion?1:0)).current;
 useEffect(()=>{
  value.setValue(reduceMotion?1:0);
  if(reduceMotion)return;
  const run=Animated.timing(value,{toValue:1,duration,easing:Easing.linear,useNativeDriver:true});run.start();
  return()=>run.stop();
 },[value,duration,reduceMotion]);
 return value;
}
const highest=-Math.min(...papers.flatMap(piece=>piece.y));
/** Paper thrown once behind the whole screen. Outside the scroll view, so it never adds scroll. */
export function CelebrationPaper({wide}:{wide:boolean}){
 const {reduceMotion}=useAppearance(),paper=useRun(tokens.motion.confetti,reduceMotion);
 const rise=useWindowDimensions().height*.21/highest;
 if(reduceMotion)return null;
 // The screen clips below the header, so the throw stays under it.
 return <View {...hidden} style={styles.papers}>
  {papers.map((piece,index)=><Animated.View key={index} style={[styles.piece,{left:wide?'28%':'50%',top:wide?'45%':'42%',width:piece.width,height:piece.height,backgroundColor:piece.color,
   opacity:paper.interpolate({inputRange:[0,.03,.75,1],outputRange:[0,1,1,0]}),transform:[
    {translateX:paper.interpolate({inputRange:paperTimes,outputRange:piece.x})},{translateY:paper.interpolate({inputRange:paperTimes,outputRange:piece.y.map(y=>y<0?y*Math.min(1,rise):y)})},
    {rotate:paper.interpolate({inputRange:[0,1],outputRange:['0deg',`${piece.turn}deg`]})},{rotateX:paper.interpolate({inputRange:[0,1],outputRange:['0deg',`${piece.flip}deg`]})}]}]}/>)}
 </View>;
}
/** A firework that opens once, then stays still. */
export function Celebration({size}:{size:number}){
 const {reduceMotion}=useAppearance(),bloom=useRun(tokens.motion.bloom,reduceMotion);
 const ease=Easing.out(Easing.cubic);
 return <View {...hidden} style={{width:size,height:size}}>
  {sparks.map((spark,index)=>{
   const inputRange=[spark.start,spark.end],width=Math.max(1.5,spark.width*size),length=Math.max(width,spark.length*size);
   return <Animated.View key={index} style={{position:'absolute',left:(size-width)/2,top:(size-length)/2,width,height:length,borderRadius:width/2,backgroundColor:spark.color,
    opacity:bloom.interpolate({inputRange:[spark.start,(spark.start+spark.end)/2],outputRange:[0,1],extrapolate:'clamp'}),transform:[{rotate:`${spark.angle}deg`},
     {translateY:bloom.interpolate({inputRange,outputRange:[-spark.from*size,-spark.to*size],easing:ease,extrapolate:'clamp'})},
     {scaleY:bloom.interpolate({inputRange,outputRange:[.2,1],easing:ease,extrapolate:'clamp'})}]}}/>;
  })}
  <Animated.View style={[styles.check,{opacity:bloom.interpolate({inputRange:[0,.12],outputRange:[0,1],extrapolate:'clamp'}),transform:[{scale:bloom.interpolate({inputRange:[0,.28,.42],outputRange:[.4,1.14,1],extrapolate:'clamp'})}]}]}>
   <AnimatedSymbol name="checkmark" size={size*.16} weight="bold" color={tokens.colors.text} effect="draw" delay={180} fallback={<View style={{width:size*.17,height:size*.1,marginTop:-size*.035,transform:[{rotate:'-45deg'}]}}>
    <View style={[styles.stroke,{left:0,top:0,bottom:0,width:size*.024,borderRadius:size*.012}]}/><View style={[styles.stroke,{left:0,right:0,bottom:0,height:size*.024,borderRadius:size*.012}]}/>
   </View>}/>
  </Animated.View>
 </View>;
}
const styles=StyleSheet.create({
 papers:{position:'absolute',top:-120,bottom:0,left:-20,right:-20,overflow:'hidden'},
 piece:{position:'absolute',borderRadius:2},
 check:{...StyleSheet.absoluteFill,alignItems:'center',justifyContent:'center'},
 stroke:{position:'absolute',backgroundColor:tokens.colors.text},
});