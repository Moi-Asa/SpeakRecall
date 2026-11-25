import {StyleSheet,Text,View} from 'react-native';
import {uiText as t} from '../lib/uiLanguage';
import {colors,LoadingState,ui} from './ui';
import {ringSegments,type LearningRingProps} from './LearningRing.types';

/** Web fallback: the same counts as bars. */
export function LearningRing({counts,streak}:LearningRingProps){
 const total=Object.values(counts).reduce((sum,count)=>sum+count,0);
 return <>
  {streak===null?<LoadingState/>:<Text style={ui.title}>{t("{count}日連続",{count:streak})}</Text>}
  {[...ringSegments].reverse().map(part=><View key={part.key} style={{gap:6}}>
   <View style={ui.row}><Text style={ui.text}>{t(part.label)}</Text><Text style={ui.note}>{counts[part.key]}</Text></View>
   <View style={styles.track}><View style={{height:7,width:`${total?100*counts[part.key]/total:0}%`,backgroundColor:part.color}}/></View>
  </View>)}
 </>;
}
const styles=StyleSheet.create({track:{height:7,borderRadius:4,backgroundColor:colors.border,overflow:'hidden'}});
