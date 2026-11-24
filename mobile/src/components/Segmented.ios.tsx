import {Host,Picker,Text} from '@expo/ui/swift-ui';
import {controlSize,disabled as inactive,labelsHidden,pickerStyle,tag} from '@expo/ui/swift-ui/modifiers';
import {designTokens as tokens} from '../../../shared/designTokens';
import type {SegmentedProps} from './Segmented';
export function Segmented<T extends string>({label,value,options,disabled=false,onChange}:SegmentedProps<T>){
 return <Host matchContents={{vertical:true}} colorScheme="dark" seedColor={tokens.colors.text} style={{width:'100%'}}>
  <Picker label={label} selection={value} onSelectionChange={next=>onChange(next as T)} modifiers={[pickerStyle('segmented'),labelsHidden(),controlSize('large'),inactive(disabled)]}>
   {options.map(option=><Text key={option.value} modifiers={[tag(option.value)]}>{option.label}</Text>)}
  </Picker>
 </Host>;
}
