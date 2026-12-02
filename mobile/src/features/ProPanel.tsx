import {useEffect,useRef,useState} from 'react';
import {Animated,Easing,Linking,Pressable,StyleSheet,Text,View} from 'react-native';
import {useLibrary} from '../lib/library';
import {useSession} from '../lib/session';
import {store,type ProProduct,type StoreProduct} from '../lib/store';
import type {StoreStatus} from '../lib/apiClient';
import {Button,LinkButton,Notice,ui,LoadingState,colors,radius,space} from '../components/ui';
import {AnimatedSymbol} from '../components/AnimatedSymbol';
import {useAppearance} from '../components/Appearance';
import {uiText as t,useUiLanguage} from '../lib/uiLanguage';

const TERMS='https://speakrecall.onrender.com/about/terms.html';
const PRIVACY='https://speakrecall.onrender.com/about/privacy.html';
/** What Pro adds, drawn as two bars each: the length says it before the numbers do. */
// Same numbers as plan_limits (supabase/migrations/20261203_free_limits.sql).
const LIMITS=[{label:'AIのカード作成',unit:'枚 / 月',free:5,pro:200},{label:'音声の評価',unit:'回 / 日',free:3,pro:50}] as const;

function money(amount:number,currency?:string|null){
 // Japanese formatting writes a full-width yen sign; App Store prices use the narrow one.
 try{return new Intl.NumberFormat('ja-JP',{style:'currency',currency:currency||'JPY',maximumFractionDigits:0}).format(amount).replace('￥','¥')}catch{return `¥${Math.round(amount)}`}
}

function LimitBars({label,unit,free,pro}:typeof LIMITS[number]){
 const {reduceMotion}=useAppearance(),grow=useRef(new Animated.Value(reduceMotion?1:0)).current;
 useEffect(()=>{if(!reduceMotion)Animated.timing(grow,{toValue:1,duration:700,delay:150,easing:Easing.out(Easing.cubic),useNativeDriver:false}).start()},[grow,reduceMotion]);
 const width=grow.interpolate({inputRange:[0,1],outputRange:['8%','100%']});
 return <View style={styles.limit} accessible accessibilityLabel={t('{label}：無料は{free}{unit}、Proは{pro}{unit}',{label:t(label),free:String(free),pro:String(pro),unit:t(unit)})}>
  <Text style={ui.note}>{t(label)}</Text>
  <View style={styles.barRow}>
   <View style={styles.track}><View style={[styles.freeBar,{width:`${Math.max(6,free/pro*100)}%`}]}/></View>
   <Text style={styles.freeValue}>{free}</Text>
  </View>
  <View style={styles.barRow}>
   <View style={styles.track}><Animated.View style={[styles.proBar,{width}]}/></View>
   <Text style={styles.proValue}>{pro}</Text>
  </View>
  <Text style={styles.unit}>{t('無料 / Pro')} · {t(unit)}</Text>
 </View>;
}

function PlanCard({item,selected,saving,perMonth,onPress,disabled}:{item:StoreProduct;selected:boolean;saving:string;perMonth:string;onPress:()=>void;disabled:boolean}){
 const yearly=item.period==='year';
 return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="radio" accessibilityState={{checked:selected,disabled}}
  accessibilityLabel={[t(yearly?'年額':'月額'),item.price,perMonth,saving].filter(Boolean).join(' · ')}
  style={({pressed})=>[styles.plan,selected&&styles.planSelected,pressed&&{opacity:.7}]}>
  <View style={styles.planTop}>
   <View style={[styles.radio,selected&&styles.radioOn]}>{selected&&<View style={styles.radioDot}/>}</View>
   <Text style={styles.planName}>{t(yearly?'年額':'月額')}</Text>
   {!!saving&&<Text style={styles.badge}>{saving}</Text>}
  </View>
  <Text style={styles.price}>{item.price}<Text style={styles.per}>{t(yearly?' / 年':' / 月')}</Text></Text>
  {!!perMonth&&<Text style={ui.note}>{perMonth}</Text>}
 </Pressable>;
}

type ViewProps={pro:boolean;subscription:StoreStatus['subscription']|undefined;products:StoreProduct[]|null;choice:ProProduct|null;onChoose:(id:ProProduct)=>void;
 busy:'buy'|'restore'|null;message:string;onBuy:()=>void;onRestore:()=>void;onManage:()=>void};

/** The Pro sheet itself, without the store, so it can be shown with sample prices too. */
export function ProView({pro,subscription:sub,products,choice,onChoose,busy,message,onBuy,onRestore,onManage}:ViewProps){
 useUiLanguage();
 const monthly=products?.find(item=>item.period==='month'),yearly=products?.find(item=>item.period==='year');
 const months=monthly?.amount&&yearly?.amount?Math.round((monthly.amount*12-yearly.amount)/monthly.amount):0;
 return <View style={styles.page}>
  <View style={styles.hero}>
   <AnimatedSymbol name={pro?'checkmark.seal.fill':'sparkles'} size={34} color={colors.text} effect="draw" fallback={<Text style={styles.heroFallback}>✦</Text>}/>
   <Text accessibilityRole="header" style={styles.heroTitle}>{t(pro?'Proを利用中です。':'もっと話せる、Pro')}</Text>
   {!pro&&<Text style={styles.heroLead}>{t('AIのカードも音声の評価も、回数を気にせず続けられます。')}</Text>}
   {pro&&sub?.expires_at&&<Text style={ui.note}>{t(sub.auto_renew===false?'{date}に終了します。':'次の更新日：{date}',{date:new Date(sub.expires_at).toLocaleDateString('ja-JP')})}</Text>}
  </View>
  {LIMITS.map(item=><LimitBars key={item.label} {...item}/>)}
  {pro?sub&&<LinkButton label={t('サブスクリプションを管理')} onPress={onManage}/>
   :products===null?<LoadingState/>:products.length===0?<Text style={ui.note}>{t('今は購入できません。しばらくしてからお試しください。')}</Text>:<>
    <View accessibilityRole="radiogroup" style={styles.plans}>
     {products.map(item=><PlanCard key={item.id} item={item} selected={choice===item.id} disabled={!!busy} onPress={()=>onChoose(item.id)}
      saving={item.period==='year'&&months>0?t('{count}か月分お得',{count:String(months)}):''}
      perMonth={item.period==='year'&&item.amount?t('1か月あたり {price}',{price:money(item.amount/12,item.currency)}):''}/>)}
    </View>
    <Button label={t('Proにする')} loading={busy==='buy'} disabled={!!busy||!choice} onPress={onBuy}/>
   </>}
  <Notice message={message}/>
  {!pro&&<Text style={styles.fine}>{t('購入するとApple IDに請求され、期間が終わる24時間前までに解約しない限り、同じ料金で自動更新されます。解約はiPhoneの設定の「サブスクリプション」からいつでもできます。')}</Text>}
  <View style={styles.links}>
   <LinkButton label={t('購入を復元')} disabled={!!busy} onPress={onRestore}/>
   <LinkButton label={t('利用規約')} onPress={()=>{void Linking.openURL(TERMS)}}/>
   <LinkButton label={t('プライバシー')} onPress={()=>{void Linking.openURL(PRIVACY)}}/>
  </View>
 </View>;
}

/** SpeakRecall Pro: what it adds, both prices from the App Store, buying, restoring and managing. */
export default function ProPanel(){
 useUiLanguage();
 const lib=useLibrary(),{session}=useSession(),owner=session?.user.id;
 const [status,setStatus]=useState<StoreStatus|null>(null),[products,setProducts]=useState<StoreProduct[]|null>(null);
 const [choice,setChoice]=useState<ProProduct|null>(null);
 const [busy,setBusy]=useState<'buy'|'restore'|null>(null),[message,setMessage]=useState('');
 const current=useRef(owner);current.current=owner;
 const verify=(signedTransaction:string)=>lib.api.verifyPurchase(signedTransaction);
 useEffect(()=>{
  let alive=true;
  if(!owner||lib.demo)return;
  void lib.api.purchaseStatus().then(value=>{if(alive)setStatus(value)}).catch(()=>{});
  void store.products().then(list=>{if(!alive)return;setProducts(list);setChoice(list.find(item=>item.period==='year')?.id??list[0]?.id??null)}).catch(()=>{if(alive)setProducts([])});
  return()=>{alive=false};
 },[owner,lib.demo,lib.api]);
 async function run(kind:'buy'|'restore'){
  if(!owner||busy||(kind==='buy'&&!choice))return;
  setBusy(kind);setMessage('');
  try{
   const result=kind==='restore'?await store.restore(verify):await store.buy(choice!,owner,verify);
   // The account may have changed while Apple's sheet was open.
   if(owner!==current.current)return;
   if(result){setStatus(result);void lib.refresh()}
   else if(kind==='restore')setMessage(t('復元できる購入はありませんでした。'));
  }catch(error){setMessage(error instanceof Error?error.message:t('購入を完了できませんでした。'))}
  finally{setBusy(null)}
 }
 if(lib.demo||!owner)return <Text style={ui.note}>{t('Proは、ログインしてから利用できます。')}</Text>;
 if(!store.available)return <Text style={ui.note}>{t('Proの購入は、iPhoneのアプリで利用できます。')}</Text>;
 return <ProView pro={status?.plan==='pro'} subscription={status?.subscription} products={products} choice={choice} onChoose={setChoice}
  busy={busy} message={message} onBuy={()=>{void run('buy')}} onRestore={()=>{void run('restore')}} onManage={()=>{void store.manage()}}/>;
}

const styles=StyleSheet.create({
 page:{gap:space.lg},
 hero:{alignItems:'center',gap:space.sm,paddingVertical:space.md},
 heroFallback:{color:colors.text,fontSize:30},
 heroTitle:{color:colors.text,fontSize:28,lineHeight:36,fontWeight:'700',letterSpacing:-0.5,textAlign:'center'},
 heroLead:{...ui.note,textAlign:'center'},
 limit:{gap:6},
 barRow:{flexDirection:'row',alignItems:'center',gap:space.sm},
 track:{flex:1,height:10,borderRadius:radius.pill,backgroundColor:colors.surface,overflow:'hidden'},
 freeBar:{height:'100%',borderRadius:radius.pill,backgroundColor:colors.controlBorder},
 proBar:{height:'100%',borderRadius:radius.pill,backgroundColor:colors.text},
 freeValue:{color:colors.muted,width:40,textAlign:'right',fontVariant:['tabular-nums'],fontSize:15},
 proValue:{color:colors.text,width:40,textAlign:'right',fontVariant:['tabular-nums'],fontSize:17,fontWeight:'700'},
 unit:{color:colors.muted,fontSize:12,lineHeight:16},
 plans:{flexDirection:'row',gap:space.md},
 plan:{flex:1,gap:4,padding:space.md,borderRadius:radius.card,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,minHeight:110},
 planSelected:{borderColor:colors.text,borderWidth:2},
 planTop:{flexDirection:'row',alignItems:'center',gap:space.sm},
 radio:{width:20,height:20,borderRadius:10,borderWidth:2,borderColor:colors.controlBorder,alignItems:'center',justifyContent:'center'},
 radioOn:{borderColor:colors.text},
 radioDot:{width:10,height:10,borderRadius:5,backgroundColor:colors.text},
 planName:{color:colors.text,fontSize:15,fontWeight:'600',flex:1},
 badge:{color:colors.background,backgroundColor:colors.text,fontSize:11,fontWeight:'700',paddingHorizontal:6,paddingVertical:2,borderRadius:radius.small,overflow:'hidden'},
 price:{color:colors.text,fontSize:24,fontWeight:'700',fontVariant:['tabular-nums']},
 per:{color:colors.muted,fontSize:13,fontWeight:'400'},
 fine:{color:colors.muted,fontSize:12,lineHeight:18},
 links:{flexDirection:'row',flexWrap:'wrap'},
});
