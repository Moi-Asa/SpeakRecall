import {StyleSheet,View} from 'react-native';
import {colors} from './ui';
import {uiText as t} from '../lib/uiLanguage';

/** Position is shown by shape; the spoken label keeps the exact numbers. */
export function PracticeProgress({current,total}:{current:number;total:number}){
 return <View accessible accessibilityRole="progressbar" accessibilityLabel={`${t('問題')} ${current} / ${total}`} accessibilityValue={{min:0,max:total,now:current}} style={styles.row}>
  {Array.from({length:total},(_,index)=><View key={index} style={[styles.bar,index<current&&styles.done]}/>)}
 </View>;
}
const styles=StyleSheet.create({
 row:{flexDirection:'row',gap:6,height:20,alignItems:'center',flex:1},
 bar:{flex:1,height:4,borderRadius:2,backgroundColor:colors.border},
 done:{backgroundColor:colors.text},
});
