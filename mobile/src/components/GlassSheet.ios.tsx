import type {ReactNode} from 'react';
import {ScrollView,View} from 'react-native';
import {BottomSheet,Button,Group,Host,HStack,Image,RNHostView,Spacer,Text,VStack} from '@expo/ui/swift-ui';
import {accessibilityLabel,buttonBorderShape,buttonStyle,disabled,font,frame,interactiveDismissDisabled,padding,presentationBackground,presentationDetents,presentationDragIndicator} from '@expo/ui/swift-ui/modifiers';
import {designTokens} from '../../../shared/designTokens';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';
import {useAppearance} from './Appearance';

/** SwiftUI's sheet owns dragging, dismissal, focus, keyboard and safe-area behavior. */
export function GlassSheet({visible,title,onClose,children,dismissible=true,half=false}:{visible:boolean;title:string;onClose:()=>void;children:ReactNode;dismissible?:boolean;half?:boolean}){
 useUiLanguage();const {glass}=useAppearance();
 return <Host colorScheme="dark" style={{position:'absolute',width:1,height:1}}>
  <BottomSheet isPresented={visible} onIsPresentedChange={value=>{if(!value&&dismissible)onClose()}}>
   <Group modifiers={[presentationDetents(half?['medium','large']:['large']),presentationDragIndicator('visible'),...(glass?[]:[presentationBackground(designTokens.colors.surface)]),interactiveDismissDisabled(!dismissible)]}>
    <VStack spacing={0} modifiers={[frame({maxWidth:Infinity,maxHeight:Infinity})]}>
     <HStack modifiers={[padding({horizontal:20,top:20,bottom:12})]}><Text modifiers={[font({textStyle:'title3',weight:'semibold'})]}>{t(title)}</Text><Spacer/>
      <Button onPress={onClose} modifiers={[buttonStyle(glass?'glass':'bordered'),buttonBorderShape('circle'),accessibilityLabel(t('閉じる')),disabled(!dismissible)]}><Image systemName="xmark" size={15} color={designTokens.colors.text} modifiers={[frame({minWidth:28,minHeight:28})]}/></Button>
     </HStack>
     <RNHostView><View style={{flex:1}}><ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,gap:16,paddingBottom:32}}>{children}</ScrollView></View></RNHostView>
    </VStack>
   </Group>
  </BottomSheet>
 </Host>;
}
