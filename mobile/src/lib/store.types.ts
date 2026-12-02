import type {StoreStatus} from './apiClient';
export const PRO_PRODUCTS=['com.moiasa.speakrecall.pro.monthly','com.moiasa.speakrecall.pro.yearly'] as const;
export type ProProduct=typeof PRO_PRODUCTS[number];
export type StoreProduct={id:ProProduct;price:string;period:'month'|'year';amount?:number|null;currency?:string|null};
/** Sends one signed transaction to the server, which checks Apple's signature and returns the plan. */
export type VerifyPurchase=(signedTransaction:string)=>Promise<StoreStatus>;
export type Store={
 available:boolean;
 products():Promise<StoreProduct[]>;
 /** Resolves null when the buyer cancels. */
 buy(id:ProProduct,accountId:string,verify:VerifyPurchase):Promise<StoreStatus|null>;
 /** Sends every purchase the store still holds; null when there is none. */
 restore(verify:VerifyPurchase):Promise<StoreStatus|null>;
 /** Keeps renewals and interrupted purchases flowing to the server while the app runs. */
 watch(verify:VerifyPurchase):()=>void;
 manage():Promise<void>;
};
