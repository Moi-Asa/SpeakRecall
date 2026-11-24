// SwiftUI only: import this from *.ios.tsx files, inside a Host.
import {useEffect} from 'react';
import type {SFSymbol} from 'expo-symbols';
import {Image,useNativeState} from '@expo/ui/swift-ui';
import {font,foregroundStyle,symbolEffect} from '@expo/ui/swift-ui/modifiers';
import {useAppearance} from './Appearance';

type Props={name:SFSymbol;size:number;color:string;weight?:'regular'|'semibold'|'bold';delay?:number};
const look=({size,color,weight='regular'}:Props)=>[font({size,weight}),foregroundStyle(color)];
/** `draw` strokes the symbol once on iOS 26, `breathe` loops on iOS 18. Earlier systems and Reduce Motion show it still. */
export function SwiftSymbol({effect,...props}:Props&{effect?:'draw'|'breathe'}){
 const {reduceMotion}=useAppearance();
 if(reduceMotion||!effect)return <Image systemName={props.name} modifiers={look(props)}/>;
 if(effect==='breathe')return <Image systemName={props.name} modifiers={[...look(props),symbolEffect({effect:'breathe',style:'pulse'})]}/>;
 return <Drawn {...props}/>;
}
function Drawn(props:Props){
 // An active drawOn hides the symbol; ending it draws the strokes.
 const undrawn=useNativeState(true),delay=props.delay??60;
 useEffect(()=>{const timer=setTimeout(()=>{undrawn.value=false},delay);return()=>clearTimeout(timer)},[undrawn,delay]);
 return <Image systemName={props.name} modifiers={[...look(props),symbolEffect({effect:'drawOn'},{isActive:undrawn})]}/>;
}
