import {uiText as t} from '../lib/uiLanguage';
import {Text as RNText,View,useWindowDimensions} from 'react-native';
import type {SFSymbol} from 'expo-symbols';
import {Button,Host,HStack,Image,ProgressView,Text,VStack} from '@expo/ui/swift-ui';
import {accessibilityLabel,accessibilityValue,buttonStyle,controlSize,disabled,font,foregroundStyle,frame,padding,tint} from '@expo/ui/swift-ui/modifiers';
import {designTokens as tokens} from '../../../shared/designTokens';
import {useAppearance} from './Appearance';

/** SwiftUI handles press feedback, accessibility and cancellation on iOS. */
export function GlassButton({label,description,onPress,disabled:inactive=false,loading=false,primary=false,error,symbol,iconOnly=false}:{symbol?:SFSymbol;fallback?:string;iconOnly?:boolean;label:string;description?:string;onPress:()=>void;disabled?:boolean;loading?:boolean;primary?:boolean;error?:string}){
 const {glass,reduceMotion}=useAppearance(),compact=useWindowDimensions().height<650,ink=primary?tokens.colors.background:tokens.colors.text;
 return <View><Host matchContents={{vertical:true}} colorScheme="dark" seedColor={tokens.colors.text} style={{width:'100%'}}>
  <Button onPress={onPress} modifiers={[buttonStyle(glass?(primary?'glassProminent':'glass'):(primary?'borderedProminent':'bordered')),controlSize('large'),tint(tokens.colors.text),disabled(inactive||loading),accessibilityLabel([label,description].filter(Boolean).join('. ')),accessibilityValue(loading?t('処理中…'):'')]}>
   <VStack spacing={2} modifiers={[frame({maxWidth:Infinity,minHeight:description?(compact?56:48):(compact?36:44)}),padding({horizontal:12,vertical:6})]}>
    <HStack spacing={8}>{loading&&(reduceMotion?<Text>…</Text>:<ProgressView/>)}{symbol&&!loading&&<Image systemName={symbol} size={18} color={ink}/>}{!iconOnly&&<Text modifiers={[font({textStyle:'headline'}),foregroundStyle(ink)]}>{label}</Text>}</HStack>
    {description&&<Text modifiers={[font({textStyle:'caption'}),foregroundStyle(ink)]}>{description}</Text>}
   </VStack>
  </Button>
 </Host>{error&&<RNText accessibilityRole="alert" style={{color:tokens.colors.error,...tokens.type.caption,marginTop:4}}>{error}</RNText>}</View>;
}
