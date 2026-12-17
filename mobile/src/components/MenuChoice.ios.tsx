import {Host,Picker,Text} from '@expo/ui/swift-ui';
import {disabled as inactive,labelsHidden,pickerStyle,tag} from '@expo/ui/swift-ui/modifiers';
import {designTokens as tokens} from '../../../shared/designTokens';
import type {SegmentedProps} from './Segmented';
/** Apple's compact pop-up menu: shows the current choice and opens the list on tap. */
export function MenuChoice<T extends string>({label,value,options,disabled=false,onChange}:SegmentedProps<T>){
 return <Host matchContents colorScheme="dark" seedColor={tokens.colors.text}>
  <Picker label={label} selection={value} onSelectionChange={next=>onChange(next as T)} modifiers={[pickerStyle('menu'),labelsHidden(),inactive(disabled)]}>
   {options.map(option=><Text key={option.value} modifiers={[tag(option.value)]}>{option.label}</Text>)}
  </Picker>
 </Host>;
}
