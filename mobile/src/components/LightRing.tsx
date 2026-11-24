// Web preview of the SwiftUI light: the same colours and sizes drawn with CSS.
import {StyleSheet,View} from 'react-native';
import type {ViewStyle} from 'react-native';
import {ring,spectrum} from '../../../shared/celebration';
import {designTokens as tokens} from '../../../shared/designTokens';
import type {LightRingProps} from './LightRing.types';

const css=(style:Record<string,unknown>)=>style as ViewStyle;
export function LightRing({size}:LightRingProps){
 return <View style={{width:size,height:size}}>{ring.layers.map(layer=>{
  const side=(ring.diameter+layer.width)*size,hole=`radial-gradient(closest-side,transparent calc(100% - ${layer.width*size+1}px),#000 calc(100% - ${layer.width*size}px),#000 calc(100% - 1px),transparent)`;
  return <View key={layer.width} style={css({position:'absolute',left:(size-side)/2,top:(size-side)/2,width:side,height:side,opacity:layer.opacity,filter:`blur(${layer.blur*size}px)`})}><View style={css({flex:1,backgroundImage:`conic-gradient(from 90deg,${spectrum().join()})`,maskImage:hole,WebkitMaskImage:hole})}/></View>;
 })}</View>;
}
export function LightFlash({size}:LightRingProps){
 const [,,pink,lilac]=tokens.celebration;
 return <View style={css({width:size,height:size,backgroundImage:`radial-gradient(closest-side,${tokens.colors.text},${pink}aa,${lilac}33,${lilac}00)`})}/>;
}
export function LightEdge({colors}:{colors:string[];width:number;height:number}){
 const ringMask='linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)';
 return <>{[{line:26,soft:26,alpha:.75},{line:9,soft:6,alpha:1}].map(({line,soft,alpha})=><View key={line} style={[StyleSheet.absoluteFill,css({opacity:alpha,filter:`blur(${soft}px)`})]}><View style={css({flex:1,padding:line,backgroundImage:`conic-gradient(from 90deg,${colors.join()})`,mask:ringMask})}/></View>)}</>;
}
