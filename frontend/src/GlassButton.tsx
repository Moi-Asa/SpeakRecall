import type {ButtonHTMLAttributes} from 'react';
import {useId} from 'react';
import LoadingLabel from './LoadingLabel';

export default function GlassButton({children,description,primary=false,className='',loading=false,error,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{description?:string;primary?:boolean;loading?:boolean;error?:string}){
 const id=useId();
 return <div className="glass-button-wrap"><button {...props} disabled={props.disabled||loading} aria-busy={loading||props['aria-busy']} aria-describedby={[props['aria-describedby'],error?id:undefined].filter(Boolean).join(' ')||undefined} type={props.type??'button'} className={`glass-button ${primary?'glass-primary':''} ${error?'glass-error':''} ${className}`} onPointerDown={event=>{event.currentTarget.style.setProperty('--press-x',`${event.clientX-event.currentTarget.getBoundingClientRect().left}px`);event.currentTarget.style.setProperty('--press-y',`${event.clientY-event.currentTarget.getBoundingClientRect().top}px`);props.onPointerDown?.(event)}}><LoadingLabel busy={loading}>{children}</LoadingLabel>{description&&<small>{description}</small>}</button>{error&&<p id={id} role="alert" className="glass-button-error">{error}</p>}</div>;
}
