import type {Store} from './store.types';
export * from './store.types';
/** Purchases exist only in the iOS app. */
export const store:Store={
 available:false,
 products:async()=>[],
 buy:async()=>null,
 restore:async()=>null,
 watch:()=>()=>{},
 manage:async()=>{},
};
