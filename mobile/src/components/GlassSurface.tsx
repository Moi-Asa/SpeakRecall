import {createContext,useContext} from 'react';
import type {ReactNode} from 'react';
import {View} from 'react-native';
import type {StyleProp,ViewStyle} from 'react-native';
import {GlassView} from 'expo-glass-effect';
import {useAppearance} from './Appearance';
import {allowGlassLayer} from '../../../shared/glassInteraction';
import {designTokens} from '../../../shared/designTokens';
const Layer=createContext(false);
export function GlassSurface({children,style,enabled=true}:{children:ReactNode;style?:StyleProp<ViewStyle>;enabled?:boolean}){
 const ancestor=useContext(Layer),{glass}=useAppearance(),real=allowGlassLayer(glass,ancestor,enabled);
 return <Layer.Provider value={ancestor||real}>{real?<GlassView colorScheme="dark" glassEffectStyle="regular" isInteractive style={style}>{children}</GlassView>:<View style={[{backgroundColor:designTokens.glass.fill},style]}>{children}</View>}</Layer.Provider>;
}
