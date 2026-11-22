import LiquidDock from './LiquidDock';
import {uiText as t,useUiLanguage} from "./uiLanguage";
type Props={current:string;onHome:()=>void;onPhrases:()=>void;onAdd?:()=>void}
export default function BottomNav({current,onHome,onPhrases,onAdd}:Props){
 useUiLanguage();
 return <LiquidDock label={t('メインナビゲーション')} selected={current==='add'?1:['library','detail','edit','classify','practice'].includes(current)?2:0} items={[
  {id:'review',label:t('復習'),onSelect:onHome},{id:'add',label:`＋ ${t('フレーズ追加')}`,onSelect:onAdd??onHome},{id:'phrases',label:t('フレーズ一覧'),onSelect:onPhrases},
 ]}/>;
}
