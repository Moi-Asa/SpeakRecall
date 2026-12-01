import {Pressable,StyleSheet,Text,View} from 'react-native';
import {hintText,type HintId} from '../../../shared/contextHints';
import {useContextHint} from '../lib/contextHints';
import {AnimatedSymbol} from './AnimatedSymbol';
import {ui,colors,radius,space} from './ui';
import {uiText as t} from '../lib/uiLanguage';
/** A bulb and a thin outline mark a hint apart from ordinary notes; the text stays the voice-over label. */
export function ContextHint({id,enabled=true}:{id:HintId;enabled?:boolean}){
 const hint=useContextHint(id,enabled);
 if(!hint.visible)return null;
 return <View style={styles.box}>
  <AnimatedSymbol name="lightbulb" size={15} color={colors.text} effect="draw" fallback={<Text style={styles.fallback} accessible={false}>✦</Text>}/>
  <Text style={[ui.note,styles.text]} accessibilityLiveRegion="polite">{t(hintText[id])}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={t('ヒントを閉じる')} onPress={hint.dismiss} style={styles.close}><Text style={{color:colors.muted}}>×</Text></Pressable>
 </View>;
}
const styles=StyleSheet.create({
 box:{flexDirection:'row',alignItems:'center',gap:space.sm,borderWidth:StyleSheet.hairlineWidth*2,borderColor:colors.controlBorder,borderRadius:radius.input,paddingLeft:space.md,minHeight:44},
 text:{flex:1,color:colors.text,paddingVertical:space.sm},
 fallback:{fontSize:13},
 close:{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'},
});
