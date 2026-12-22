import {useRef,useState} from 'react';
import {Text,View,useWindowDimensions} from 'react-native';
import {ratings,type BinaryRating} from '../../../shared/domain/practiceModel';
import {GlassButton} from './GlassButton';
import {RatingChoices} from './RatingChoices';
import {ui} from './ui';
import {guideRef} from '../lib/guide';
import {uiText as t} from '../lib/uiLanguage';

/** A reversible UI selection. Only confirmation reaches the existing rating flow. */
export function ReviewRating({disabled,loading,onRate,onGood}:{disabled:boolean;loading:boolean;onRate:(rating:BinaryRating)=>void;onGood:()=>void}){
 const compact=useWindowDimensions().height<650;
 const [choice,setChoice]=useState<BinaryRating|null>(null),committed=useRef(false);
 function choose(value:BinaryRating){if(disabled||committed.current)return;setChoice(value);if(value==='recalled'&&choice!=='recalled')onGood()}
 return <View ref={guideRef.rating} collapsable={false} style={{gap:12,minHeight:compact?0:152}}>
  <Text style={[ui.note,{textAlign:'center'}]}>{t('答えを見る前に、言えましたか？')}</Text>
  <RatingChoices choice={choice} disabled={disabled} onChoose={choose} items={ratings.map(item=>({value:item.value,label:t(item.label),description:t(item.description)}))}/>
  {choice&&<GlassButton iconOnly symbol="arrow.right" fallback="→" label={t('この評価で記録')} primary disabled={disabled} loading={loading} onPress={()=>{if(disabled||loading||committed.current)return;committed.current=true;onRate(choice)}}/>}
 </View>;
}
