import {StyleSheet,Text,View} from 'react-native';
import type {SpentQuota} from '../../../shared/aiQuota';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';
import {colors,typography} from './ui';

/** Says why AI creation stopped, and when it returns. */
export function QuotaNote({quota}:{quota:SpentQuota}){
 const {language}=useUiLanguage();
 return <View style={styles.box} accessibilityLiveRegion="polite">
  <View style={styles.bar} accessible={false}/>
  <Text style={styles.text}>{t('今月のAI枠 {used} / {limit} · {date}に戻ります',{used:quota.used,limit:quota.limit,date:quota.reset[language]})}</Text>
 </View>;
}
const styles=StyleSheet.create({
 box:{gap:8},bar:{height:4,borderRadius:2,backgroundColor:colors.muted},
 text:{...typography.label,fontVariant:['tabular-nums'],color:colors.text},
});