import {Pressable,Text,View} from 'react-native';
import {hintText,type HintId} from '../../../shared/contextHints';
import {useContextHint} from '../lib/contextHints';
import {ui,colors} from './ui';
import {uiText as t} from '../lib/uiLanguage';
export function ContextHint({id,enabled=true}:{id:HintId;enabled?:boolean}){
 const hint=useContextHint(id,enabled);return hint.visible?<View style={{flexDirection:'row',alignItems:'center',gap:8}}><Text style={[ui.note,{flex:1}]} accessibilityLiveRegion="polite">{t(hintText[id])}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('ヒントを閉じる')} onPress={hint.dismiss} style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}><Text style={{color:colors.muted}}>×</Text></Pressable></View>:null;
}
