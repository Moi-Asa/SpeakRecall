import {Linking} from 'react-native';
import {deepLinkToSubscriptions,fetchProducts,finishTransaction,getAvailablePurchases,initConnection,purchaseErrorListener,purchaseUpdatedListener,requestPurchase} from 'expo-iap';
import type {Purchase} from 'expo-iap';
import type {StoreStatus} from './apiClient';
import {PRO_PRODUCTS,type ProProduct,type Store,type StoreProduct,type VerifyPurchase} from './store.types';
export * from './store.types';

let connecting:Promise<unknown>|null=null;
const connect=()=>connecting??=initConnection().catch(error=>{connecting=null;throw error});
const isPro=(id:string):id is ProProduct=>(PRO_PRODUCTS as readonly string[]).includes(id);
const signed=(purchase:Purchase)=>purchase.purchaseToken??null;

/** The transaction is finished only after the server accepted it, so an interrupted purchase is retried. */
async function settle(purchase:Purchase,verify:VerifyPurchase){
 const token=signed(purchase);
 if(!token||!isPro(purchase.productId))return null;
 const status=await verify(token);
 await finishTransaction({purchase,isConsumable:false}).catch(()=>{});
 return status;
}

export const store:Store={
 available:true,
 async products(){
  await connect();
  const found=await fetchProducts({skus:[...PRO_PRODUCTS],type:'subs'});
  const list:StoreProduct[]=[];
  for(const item of (found??[]) as Array<{id:string;displayPrice:string;price?:number|null;currency?:string|null;subscriptionPeriodUnitIOS?:string|null}>){
   if(isPro(item.id))list.push({id:item.id,price:item.displayPrice,amount:item.price,currency:item.currency,period:item.subscriptionPeriodUnitIOS==='year'||item.id.endsWith('yearly')?'year':'month'});
  }
  return list.sort((a,b)=>a.period===b.period?0:a.period==='month'?-1:1);
 },
 async buy(id,accountId,verify){
  await connect();
  return new Promise<StoreStatus|null>((resolve,reject)=>{
   let done=false;
   const finish=(fn:()=>void)=>{if(done)return;done=true;updated.remove();failed.remove();fn()};
   const updated=purchaseUpdatedListener(purchase=>{
    if(purchase.productId!==id)return;
    settle(purchase,verify).then(status=>finish(()=>resolve(status)),error=>finish(()=>reject(error)));
   });
   const failed=purchaseErrorListener(error=>{
    finish(()=>String(error.code)==='user-cancelled'?resolve(null):reject(new Error('購入を完了できませんでした。')));
   });
   // The account id ties the subscription to this SpeakRecall account on Apple's side.
   requestPurchase({request:{apple:{sku:id,appAccountToken:accountId}},type:'subs'}).catch(error=>finish(()=>reject(error)));
  });
 },
 async restore(verify){
  await connect();
  let last:StoreStatus|null=null;
  for(const purchase of await getAvailablePurchases())last=(await settle(purchase,verify))??last;
  return last;
 },
 watch(verify){
  const listener=purchaseUpdatedListener(purchase=>{void settle(purchase,verify).catch(()=>{})});
  // Purchases paid but not yet sent (the app closed in between) are sent once at start.
  void connect().then(()=>getAvailablePurchases()).then(list=>Promise.all(list.map(item=>settle(item,verify).catch(()=>null)))).catch(()=>{});
  return()=>listener.remove();
 },
 async manage(){
  try{await connect();await deepLinkToSubscriptions()}
  catch{await Linking.openURL('https://apps.apple.com/account/subscriptions')}
 },
};
