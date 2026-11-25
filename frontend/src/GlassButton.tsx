import type {ButtonHTMLAttributes} from 'react';
import {useId} from 'react';
import LoadingLabel from './LoadingLabel';
import {ThinkingDots,ThinkingText,useThinking} from './Thinking';

export default function GlassButton({children,description,primary=false,className='',loading=false,thinking,error,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{description?:string;primary?:boolean;loading?:boolean;/** The words shown while AI works. Without it, `loading` shows a spinner. */thinking?:string;error?:string}){
 const id=useId(),waiting=useThinking(loading&&thinking!==undefined);
 return <div className="glass-button-wrap"><button {...props} disabled={props.disabled||loading} aria-busy={loading||props['aria-busy']} aria-describedby={[props['aria-describedby'],error?id:undefined].filter(Boolean).join(' ')||undefined} type={props.type??'button'} className={`glass-button ${primary?'glass-primary':''} ${error?'glass-error':''} ${waiting?'is-thinking':''} ${className}`} onPointerDown={event=>{event.currentTarget.style.setProperty('--press-x',`${event.clientX-event.currentTarget.getBoundingClientRect().left}px`);event.currentTarget.style.setProperty('--press-y',`${event.clientY-event.currentTarget.getBoundingClientRect().top}px`);props.onPointerDown?.(event)}}>{waiting?<span className="button-label"><ThinkingDots size={24}/><ThinkingText>{thinking!}</ThinkingText></span>:<LoadingLabel busy={loading&&thinking===undefined}>{children}</LoadingLabel>}{description&&<small>{description}</small>}</button>{error&&<p id={id} role="alert" className="glass-button-error">{error}</p>}</div>;
}
