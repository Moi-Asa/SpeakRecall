import {useLayoutEffect,useRef,useState} from 'react';
import {ratings,type BinaryRating} from './practiceModel';
import {uiText as t} from './uiLanguage';

const marks:Record<BinaryRating,string>={not_yet:'M4 5v5h5M4 10a8 8 0 1 1 1 9',recalled:'m5 12.5 4.5 4.5L19 7.5'};
/** A reversible selection. Only the arrow reaches the existing rating flow. */
export default function ReviewRating({onRate,onGood}:{onRate:(rating:BinaryRating)=>void;onGood:()=>void}){
 const [choice,setChoice]=useState<BinaryRating|null>(null),committed=useRef(false),confirm=useRef<HTMLButtonElement>(null);
 useLayoutEffect(()=>{if(choice)confirm.current?.focus({preventScroll:true})},[choice]);
 function choose(value:BinaryRating){if(committed.current)return;if(value==='recalled'&&choice!=='recalled')onGood();setChoice(value)}
 return <div className="review-rating">
  <p className="form-note" id="review-rating-guide">{t('答えを見る前に、言えましたか？')}</p>
  <div className="review-rating-options" role="group" aria-labelledby="review-rating-guide">{ratings.map(item=><button type="button" key={item.value} className="rating-choice" aria-pressed={choice===item.value} title={t(item.description)} onClick={()=>choose(item.value)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={marks[item.value]}/></svg>{t(item.label)}</button>)}</div>
  {choice&&<button ref={confirm} type="button" className="rating-confirm" aria-label={t('この評価で記録')} onClick={()=>{if(committed.current)return;committed.current=true;onRate(choice)}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>}
  <span className="sr-only" role="status">{choice?t(choice==='recalled'?'「言えた」で記録します。':'「まだ」で記録します。'):''}</span>
 </div>;
}
