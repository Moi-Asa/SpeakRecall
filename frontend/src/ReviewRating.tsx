import {useLayoutEffect,useRef,useState} from 'react';
import {ratings,type BinaryRating} from './practiceModel';
import GlassButton from './GlassButton';
import {uiText as t} from './uiLanguage';

export default function ReviewRating({onRate,onGood}:{onRate:(rating:BinaryRating)=>void;onGood:()=>void}){
 const [choice,setChoice]=useState<BinaryRating|null>(null),committed=useRef(false),interacted=useRef(false),container=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{if(interacted.current)container.current?.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true})},[choice]);
 return <div ref={container} className="review-rating">
  {choice?<>
   <p className="form-note" role="status">{t(choice==='recalled'?'「言えた」で記録します。':'「まだ」で記録します。')}</p>
   <GlassButton primary onClick={()=>{if(committed.current)return;committed.current=true;onRate(choice)}}>{t('この評価で記録')}</GlassButton>
   <button type="button" className="text-button" onClick={()=>{if(!committed.current)setChoice(null)}}>{t('選び直す')}</button>
  </>:<>
   <p className="form-note" id="review-rating-guide">{t('答えを見る前に、言えましたか？')}</p>
   <div className="review-rating-options" role="group" aria-labelledby="review-rating-guide">{ratings.map(item=><GlassButton key={item.value} description={t(item.description)} onClick={()=>{if(committed.current)return;interacted.current=true;setChoice(item.value);if(item.value==='recalled')onGood()}}>{t(item.label)}</GlassButton>)}</div>
  </>}
 </div>;
}
