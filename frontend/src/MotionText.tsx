import type {ReactNode} from 'react';
export function MotionText({children,className='',transitionKey,live=false}:{children:ReactNode;className?:string;transitionKey?:string|number;live?:boolean}){return <div key={transitionKey} role={live?'status':undefined} aria-atomic={live||undefined} className={`motion-text ${className}`}>{children}</div>}
export function AmbientResponse({signal}:{signal:number}){return signal?<div className="ambient-clip" aria-hidden="true"><div key={signal} className="review-ambient"/></div>:null}
