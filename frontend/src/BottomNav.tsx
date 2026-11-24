import LiquidDock from './LiquidDock';
import {uiText as t,useUiLanguage} from "./uiLanguage";
const icon=(path:string)=><svg className="dock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={path}/></svg>;
type Props={current:string;onHome:()=>void;onPhrases:()=>void;onAdd?:()=>void}
export default function BottomNav({current,onHome,onPhrases,onAdd}:Props){
 useUiLanguage();
 return <LiquidDock label={t('メインナビゲーション')} selected={current==='add'?1:['library','detail','edit','classify','practice'].includes(current)?2:0} items={[
  {id:'review',icon:icon('M4 5v5h5M4 10a8 8 0 1 1 1 9'),label:t('復習'),onSelect:onHome},{id:'add',icon:icon('M12 4v16M4 12h16'),label:t('追加'),onSelect:onAdd??onHome},{id:'phrases',icon:icon('M5 5h14M5 12h14M5 19h14'),label:t('フレーズ一覧'),onSelect:onPhrases},
 ]}/>;
}
