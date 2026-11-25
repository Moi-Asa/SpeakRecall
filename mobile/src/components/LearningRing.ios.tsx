import {useEffect,useState} from 'react';
import {Chart,Host,HStack,Image,ProgressView,Text,VStack,ZStack} from '@expo/ui/swift-ui';
import {accessibilityElement,accessibilityHidden,accessibilityLabel,Animation,animation,contentTransition,font,foregroundStyle,frame,lineLimit,minimumScaleFactor,monospacedDigit} from '@expo/ui/swift-ui/modifiers';
import {designTokens as tokens} from '../../../shared/designTokens';
import {uiText as t} from '../lib/uiLanguage';
import {useAppearance} from './Appearance';
import {ringSegments,type LearningRingProps} from './LearningRing.types';

const SIZE=208;
export function LearningRing({counts,streak,todayDone}:LearningRingProps){
 const {reduceMotion}=useAppearance(),[shown,setShown]=useState(reduceMotion?streak??0:0);
 useEffect(()=>{
  if(streak===null)return;
  const timer=setTimeout(()=>setShown(streak),reduceMotion?0:250);
  return()=>clearTimeout(timer);
 },[streak,reduceMotion]);
 const parts=ringSegments.filter(part=>counts[part.key]>0);
 const data=parts.length?parts.map(part=>({x:part.key,y:counts[part.key],color:part.color})):[{x:'none',y:1,color:tokens.colors.border}];
 return <Host matchContents={{vertical:true}} colorScheme="dark" style={{width:'100%'}}>
  <VStack spacing={24} modifiers={[frame({maxWidth:Infinity})]}>
   <ZStack modifiers={[frame({width:SIZE,height:SIZE}),accessibilityElement('ignore'),accessibilityLabel(streak===null?'…':t('{count}日連続',{count:streak}))]}>
    <Chart type="pie" data={data} showGrid={false} showLegend={false} animate={!reduceMotion} pieStyle={{innerRadius:.84,angularInset:parts.length>1?1.5:0,cornerRadius:parts.length>1?6:0,opacity:1}} modifiers={[frame({width:SIZE,height:SIZE})]}/>
    {streak===null?(reduceMotion?<Text>…</Text>:<ProgressView/>):<VStack spacing={0}>
     <Image systemName={todayDone?'flame.fill':'flame'} modifiers={[font({size:24,weight:'semibold'}),foregroundStyle(todayDone?tokens.colors.active:tokens.colors.muted)]}/>
     <Text modifiers={[font({size:72,weight:'bold',design:'rounded'}),monospacedDigit(),foregroundStyle(tokens.colors.text),lineLimit(1),minimumScaleFactor(.5),contentTransition('numericText'),...(reduceMotion?[]:[animation(Animation.spring({duration:.7}),shown)]),frame({maxWidth:SIZE*.7})]}>{String(shown)}</Text>
    </VStack>}
   </ZStack>
   <HStack spacing={0} modifiers={[frame({maxWidth:Infinity})]}>{[...ringSegments].reverse().map(part=><VStack key={part.key} spacing={4} modifiers={[frame({maxWidth:Infinity}),accessibilityElement('ignore'),accessibilityLabel(`${t(part.label)} ${counts[part.key]}`)]}>
    <HStack spacing={6}><Image systemName={part.symbol} modifiers={[font({textStyle:'footnote'}),foregroundStyle(part.color)]}/><Text modifiers={[font({textStyle:'headline'}),monospacedDigit(),foregroundStyle(tokens.colors.text)]}>{String(counts[part.key])}</Text></HStack>
    <Text modifiers={[font({textStyle:'caption'}),foregroundStyle(tokens.colors.muted),lineLimit(1),minimumScaleFactor(.7),accessibilityHidden()]}>{t(part.label)}</Text>
   </VStack>)}</HStack>
  </VStack>
 </Host>;
}
