import {Pressable,Text} from 'react-native';
import {colors} from './ui';
import type {SegmentedProps} from './Segmented';
/** Fallback outside iOS: one button that steps to the next choice. */
export function MenuChoice<T extends string>({label,value,options,disabled=false,onChange}:SegmentedProps<T>){
 const index=Math.max(0,options.findIndex(option=>option.value===value)),current=options[index];
 return <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label??''}`} disabled={disabled} onPress={()=>onChange(options[(index+1)%options.length].value)} style={{minHeight:44,paddingHorizontal:12,justifyContent:'center',borderRadius:22,backgroundColor:colors.surface,opacity:disabled?.45:1}}><Text style={{fontSize:15,color:colors.text}}>{current?.label} ▾</Text></Pressable>;
}
