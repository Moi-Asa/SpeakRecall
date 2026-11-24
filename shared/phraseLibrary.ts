import type {StoredPhrase} from './domain/phraseStorage';
import {masteryOf} from './domain/mastery.ts';
export type PhraseFilter='all'|'new'|'learning'|'practicing'|'mastering'|'pending'|'failed';
export const phraseFilters:PhraseFilter[]=['all','new','learning','practicing','mastering','pending','failed'];
export const phraseFilterLabels:Record<PhraseFilter,string>={all:'すべて',new:'未学習',learning:'学習中',practicing:'復習中',mastering:'習得済み',pending:'教材を準備中',failed:'準備に失敗'};
export function filterPhrases(cards:StoredPhrase[],query:string,filter:PhraseFilter='all'){
 const terms=query.normalize('NFKC').trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
 return cards.filter(card=>{
  const text=`${card.japanese} ${card.english} ${card.context}`.normalize('NFKC').toLocaleLowerCase();
  if(!terms.every(term=>text.includes(term)))return false;
  if(filter==='pending')return card.materialStatus==='pending'||card.materialStatus==='processing';
  if(filter==='failed')return card.materialStatus==='failed';
  if(filter==='new')return card.hasReviewed===false||(card.hasReviewed===undefined&&!card.attempts?.length&&!card.reviews?.length);
  return filter==='all'||masteryOf(card).level===filter;
 });
}
