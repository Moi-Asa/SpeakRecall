import {StyleSheet} from 'react-native';
import {Circle,Host,RoundedRectangle,ZStack} from '@expo/ui/swift-ui';
import {blur,foregroundStyle,frame,opacity,strokeBorder} from '@expo/ui/swift-ui/modifiers';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ring,spectrum} from '../../../shared/celebration';
import {designTokens as tokens} from '../../../shared/designTokens';
import type {LightRingProps} from './LightRing.types';

const clear=foregroundStyle('#00000000'),center={x:.5,y:.5};
/** SwiftUI angular gradient with blurred copies, drawn once. The parent turns it. */
export function LightRing({size}:LightRingProps){
 return <Host colorScheme="dark" ignoreSafeArea="all" style={{width:size,height:size}}><ZStack modifiers={[frame({width:size,height:size})]}>
  {ring.layers.map(layer=>{
   const side=(ring.diameter+layer.width)*size;
   return <Circle key={layer.width} modifiers={[clear,frame({width:side,height:side}),strokeBorder({content:{type:'angularGradient',colors:spectrum(),center},style:{lineWidth:layer.width*size},shape:'circle'}),blur(layer.blur*size),opacity(layer.opacity)]}/>;
  })}
 </ZStack></Host>;
}
/** The flash of light that opens the ring. */
export function LightFlash({size}:LightRingProps){
 const [,,pink,lilac]=tokens.celebration;
 return <Host colorScheme="dark" ignoreSafeArea="all" style={{width:size,height:size}}><Circle modifiers={[frame({width:size,height:size}),foregroundStyle({type:'radialGradient',colors:[tokens.colors.text,`${pink}aa`,`${lilac}33`,`${lilac}00`],center,startRadius:0,endRadius:size/2})]}/></Host>;
}
/** Light along the edge of the screen, following the display's corners. */
export function LightEdge({colors,width,height}:{colors:string[];width:number;height:number}){
 // Devices with a home indicator have rounded displays.
 const corner=useSafeAreaInsets().bottom>0?55:0;
 return <Host colorScheme="dark" ignoreSafeArea="all" style={StyleSheet.absoluteFill}><ZStack modifiers={[frame({width,height})]}>
  {[{line:26,soft:26,alpha:.75},{line:9,soft:6,alpha:1}].map(({line,soft,alpha})=><RoundedRectangle key={line} cornerRadius={corner} modifiers={[clear,frame({width,height}),strokeBorder({content:{type:'angularGradient',colors,center},style:{lineWidth:line},shape:'roundedRectangle',cornerRadius:corner}),blur(soft),opacity(alpha)]}/>)}
 </ZStack></Host>;
}
