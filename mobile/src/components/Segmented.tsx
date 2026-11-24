import {Pressable,StyleSheet,Text,View} from 'react-native';
import {colors} from './ui';
export type SegmentedProps<T extends string>={label:string;value:T;options:{value:T;label:string}[];disabled?:boolean;onChange:(value:T)=>void};
export function Segmented<T extends string>({label,value,options,disabled=false,onChange}:SegmentedProps<T>){
 return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>{options.map(option=>{
  const selected=option.value===value;
  return <Pressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{checked:selected,disabled}} aria-checked={selected} disabled={disabled} onPress={()=>onChange(option.value)} style={[styles.item,selected&&styles.selected,disabled&&styles.disabled]}><Text style={[styles.text,selected&&styles.strong]}>{option.label}</Text></Pressable>;
 })}</View>;
}
const styles=StyleSheet.create({
 row:{flexDirection:'row',padding:4,borderRadius:26,backgroundColor:colors.surface},
 item:{flex:1,minHeight:44,borderRadius:22,alignItems:'center',justifyContent:'center'},
 selected:{backgroundColor:colors.controlBorder},disabled:{opacity:.45},text:{fontSize:15,color:colors.text},strong:{fontWeight:'600',color:'#ffffff'},
});
