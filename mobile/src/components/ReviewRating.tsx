import {useRef,useState} from 'react';
import {Text,View,useWindowDimensions} from 'react-native';
import {ratings,type BinaryRating} from '../../../shared/domain/practiceModel';
import {GlassButton} from './GlassButton';
import {LinkButton,ui} from './ui';
import {uiText as t} from '../lib/uiLanguage';

/** A reversible UI selection. Only confirmation reaches the existing rating flow. */
export function ReviewRating({disabled,loading,onRate,onGood}:{disabled:boolean;loading:boolean;onRate:(rating:BinaryRating)=>void;onGood:()=>void}){
 const compact=useWindowDimensions().height<650;
 const [choice,setChoice]=useState<BinaryRating|null>(null),committed=useRef(false);
 return <View style={{gap:8,minHeight:compact?0:132}}>
  {choice?<>
   <View style={[ui.row,{justifyContent:'space-between'}]}><Text style={[ui.note,{flex:1}]} accessibilityLiveRegion="polite">{t(choice==='recalled'?'「言えた」で記録します。':'「まだ」で記録します。')}</Text><LinkButton label={t('選び直す')} disabled={disabled} onPress={()=>{if(!committed.current)setChoice(null)}}/></View>
   <GlassButton label={t('この評価で記録')} primary disabled={disabled} loading={loading} onPress={()=>{if(disabled||committed.current)return;committed.current=true;onRate(choice)}}/>
  </>:<>
   <Text style={[ui.note,{textAlign:'center'}]}>{t('答えを見る前に、言えましたか？')}</Text>
   <View style={[ui.row,{gap:16}]}>{ratings.map(item=><View key={item.value} style={ui.fill}><GlassButton label={t(item.label)} description={t(item.description)} disabled={disabled} onPress={()=>{if(disabled||committed.current)return;setChoice(item.value);if(item.value==='recalled')onGood()}}/></View>)}</View>
  </>}
 </View>;
}
