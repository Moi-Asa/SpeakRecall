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
/** Words and phrases share one card list; this only decides which to show or review. */
export type CardKind='word'|'phrase';
export type KindFilter='all'|CardKind;
export const kindFilters:KindFilter[]=['all','word','phrase'];
export const kindFilterLabels:Record<KindFilter,string>={all:'すべて',word:'単語',phrase:'フレーズ'};
/** AI cards use their practice type. Manual cards and cards still being prepared count as words when the English is one or two words. */
export function cardKind(card:Pick<StoredPhrase,'english'|'practiceType'|'materials'>):CardKind{
 const type=card.practiceType??card.materials?.practice_type;
 if(type==='vocabulary')return 'word';
 if(type)return 'phrase';
 return card.english.trim().replace(/[.!?]+$/u,'').split(/\s+/u).filter(Boolean).length<=2?'word':'phrase';
}
export function filterKind<T extends Pick<StoredPhrase,'english'|'practiceType'|'materials'>>(cards:T[],kind:KindFilter){
 return kind==='all'?cards:cards.filter(card=>cardKind(card)===kind);
}
/** List title. Cards from a paraphrase set read "show → indicate"; the full task stays in the detail. */
export function phraseTitle(card:Pick<StoredPhrase,'japanese'|'targetExpression'|'materials'>){
 const base=card.materials?.paraphraseBase,target=card.targetExpression??card.materials?.target_structure;
 return base&&target?`${base} → ${target}`:card.japanese;
}
