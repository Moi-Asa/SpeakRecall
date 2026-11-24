import {Button,GlassEffectContainer,Host,HStack,Text} from '@expo/ui/swift-ui';
import {accessibilityAddTraits,accessibilityHint,accessibilityLabel,buttonBorderShape,buttonStyle,controlSize,disabled as inactive,font,foregroundStyle,frame,opacity,tint} from '@expo/ui/swift-ui/modifiers';
import {designTokens as tokens} from '../../../shared/designTokens';
import {useAppearance} from './Appearance';
import {SwiftSymbol} from './SwiftSymbol';
import type {RatingChoicesProps} from './RatingChoices.types';

/** Native glass buttons share one container, so selection reads as one control. */
export function RatingChoices({choice,disabled,onChoose,items}:RatingChoicesProps){
 const {glass}=useAppearance();
 return <Host matchContents={{vertical:true}} colorScheme="dark" seedColor={tokens.colors.text} style={{width:'100%'}}>
  <GlassEffectContainer spacing={12}><HStack spacing={12}>{items.map(item=>{
   const selected=choice===item.value;
   return <Button key={item.value} onPress={()=>onChoose(item.value)} modifiers={[
    buttonStyle(glass?'glass':'bordered'),buttonBorderShape('capsule'),controlSize('large'),tint(tokens.colors.text),inactive(disabled),opacity(choice===null||selected?1:.5),
    accessibilityLabel(item.label),accessibilityHint(item.description),...(selected?[accessibilityAddTraits(['isSelected'])]:[]),
   ]}>
    <HStack spacing={8} modifiers={[frame({maxWidth:Infinity,minHeight:32})]}>
     <SwiftSymbol key={selected?'selected':'idle'} name={item.value==='recalled'?(selected?'checkmark.circle':'checkmark'):(selected?'arrow.counterclockwise.circle':'arrow.counterclockwise')} size={selected?22:17} weight="semibold" color={tokens.colors.text} effect={selected?'draw':undefined}/>
     <Text modifiers={[font({textStyle:'headline'}),foregroundStyle(tokens.colors.text)]}>{item.label}</Text>
    </HStack>
   </Button>;
  })}</HStack></GlassEffectContainer>
 </Host>;
}
