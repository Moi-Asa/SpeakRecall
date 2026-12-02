import {useEffect,useRef,useState} from 'react';
import {Linking,Text,View} from 'react-native';
import {useLibrary} from '../lib/library';
import {useSession} from '../lib/session';
import {store,type ProProduct,type StoreProduct} from '../lib/store';
import type {StoreStatus} from '../lib/apiClient';
import {Button,LinkButton,Notice,ui,LoadingState} from '../components/ui';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';

const TERMS='https://speakrecall.onrender.com/about/terms.html';
const PRIVACY='https://speakrecall.onrender.com/about/privacy.html';

/** SpeakRecall Pro: what it adds, both prices from the App Store, buying, restoring and managing. */
export default function ProPanel(){
 useUiLanguage();
 const lib=useLibrary(),{session}=useSession(),owner=session?.user.id;
 const [status,setStatus]=useState<StoreStatus|null>(null),[products,setProducts]=useState<StoreProduct[]|null>(null);
 const [busy,setBusy]=useState<ProProduct|'restore'|null>(null),[message,setMessage]=useState('');
 const current=useRef(owner);current.current=owner;
 const verify=(signedTransaction:string)=>lib.api.verifyPurchase(signedTransaction);
 useEffect(()=>{
  let alive=true;
  if(!owner||lib.demo)return;
  void lib.api.purchaseStatus().then(value=>{if(alive)setStatus(value)}).catch(()=>{});
  void store.products().then(list=>{if(alive)setProducts(list)}).catch(()=>{if(alive)setProducts([])});
  return()=>{alive=false};
 },[owner,lib.demo,lib.api]);
 async function run(kind:ProProduct|'restore'){
  if(!owner||busy)return;
  setBusy(kind);setMessage('');
  try{
   const result=kind==='restore'?await store.restore(verify):await store.buy(kind,owner,verify);
   // The account may have changed while Apple's sheet was open.
   if(owner!==current.current)return;
   if(result){setStatus(result);void lib.refresh()}
   else if(kind==='restore')setMessage(t('復元できる購入はありませんでした。'));
  }catch(error){setMessage(error instanceof Error?error.message:t('購入を完了できませんでした。'))}
  finally{setBusy(null)}
 }
 if(lib.demo||!owner)return <Text style={ui.note}>{t('Proは、ログインしてから利用できます。')}</Text>;
 if(!store.available)return <Text style={ui.note}>{t('Proの購入は、iPhoneのアプリで利用できます。')}</Text>;
 const pro=status?.plan==='pro',sub=status?.subscription;
 return <View style={{gap:12}}>
  <Text style={ui.text}>{t('AIのカード作成 月200枚（無料は15枚）')}</Text>
  <Text style={ui.text}>{t('音声の評価 1日50回（無料は10回）')}</Text>
  {pro?<>
   <Text style={ui.text}>{t('Proを利用中です。')}</Text>
   {sub?.expires_at&&<Text style={ui.note}>{t(sub.auto_renew===false?'{date}に終了します。':'次の更新日：{date}',{date:new Date(sub.expires_at).toLocaleDateString('ja-JP')})}</Text>}
   {sub&&<LinkButton label={t('サブスクリプションを管理')} onPress={()=>{void store.manage()}}/>}
  </>:products===null?<LoadingState/>:products.length===0?<Text style={ui.note}>{t('今は購入できません。しばらくしてからお試しください。')}</Text>:
   products.map((item,index)=><Button key={item.id} quiet={index>0} label={t(item.period==='year'?'年額 {price}':'月額 {price}',{price:item.price})} loading={busy===item.id} disabled={!!busy} onPress={()=>{void run(item.id)}}/>)}
  <Notice message={message}/>
  {!pro&&<Text style={ui.note}>{t('購入するとApple IDに請求され、期間が終わる24時間前までに解約しない限り、同じ料金で自動更新されます。解約はiPhoneの設定の「サブスクリプション」からいつでもできます。')}</Text>}
  <LinkButton label={t('購入を復元')} disabled={!!busy} onPress={()=>{void run('restore')}}/>
  <View style={{flexDirection:'row',flexWrap:'wrap'}}>
   <LinkButton label={t('利用規約')} onPress={()=>{void Linking.openURL(TERMS)}}/>
   <LinkButton label={t('プライバシー')} onPress={()=>{void Linking.openURL(PRIVACY)}}/>
  </View>
 </View>;
}
