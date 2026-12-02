export type ApiAccess={authenticated:true;private_enabled:boolean;allowed:boolean}
export type ApiUsage={month:string;limit:number;used:number;api_calls:number;input_tokens:number;output_tokens:number;
 /** Present once 20261203_free_limits.sql is applied. */
 plan?:'free'|'pro';intro_until?:string|null}
export type ApiBootstrap<Card>={access:ApiAccess;cards:Card[];usage:ApiUsage|null}
