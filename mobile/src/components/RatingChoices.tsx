import {Pressable,StyleSheet,Text,View} from 'react-native';
import {colors} from './ui';
import type {RatingChoicesProps} from './RatingChoices.types';

/** Web and non-iOS fallback. Shape, mark and fill carry the choice, not colour alone. */
export function RatingChoices({choice,disabled,onChoose,items}:RatingChoicesProps){
 return <View accessibilityRole="radiogroup" style={styles.row}>{items.map(item=>{
  const selected=choice===item.value;
  return <Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={item.label} accessibilityHint={item.description} accessibilityState={{checked:selected,disabled}} aria-checked={selected} disabled={disabled} onPress={()=>onChoose(item.value)}
   style={({pressed})=>[styles.choice,selected&&styles.selected,choice!==null&&!selected&&styles.other,pressed&&!selected&&styles.pressed,disabled&&styles.disabled]}>
   <Text aria-hidden style={[styles.mark,choice!==null&&!selected&&styles.faint]}>{item.value==='recalled'?'✓':'↺'}</Text>
   <Text style={[styles.label,choice!==null&&!selected&&styles.faint]}>{item.label}</Text>
  </Pressable>;
 })}</View>;
}
const styles=StyleSheet.create({
 row:{flexDirection:'row',gap:12},
 choice:{flex:1,minHeight:56,borderRadius:28,borderWidth:2,borderColor:colors.controlBorder,backgroundColor:colors.surface,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},
 selected:{backgroundColor:colors.pressed,borderColor:colors.text,borderWidth:3},other:{backgroundColor:'transparent',borderColor:colors.border},
 pressed:{backgroundColor:colors.pressed},disabled:{opacity:.45},
 mark:{fontSize:18,color:colors.text},label:{fontSize:17,fontWeight:'600',color:colors.text},faint:{color:colors.muted},
});
