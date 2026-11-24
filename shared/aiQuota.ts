import type {ApiUsage} from './apiContract.ts'
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
export type SpentQuota={used:number;limit:number;reset:{ja:string;en:string}}
/** Display only. The server decides the limit; the month is the Japan-time month it returned. */
export function spentQuota(usage:Pick<ApiUsage,'month'|'limit'|'used'>|null|undefined):SpentQuota|null{
 if(!usage||usage.used<usage.limit)return null
 const month=Number(/^\d{4}-(\d{2})/.exec(usage.month)?.[1])
 if(!(month>=1&&month<=12))return null
 const next=month%12
 return {used:usage.used,limit:usage.limit,reset:{ja:`${next+1}月1日`,en:`${months[next]} 1`}}
}