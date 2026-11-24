import {flushSync} from 'react-dom';
/** Input commits immediately; the browser owns the cancellable visual transition. */
export function phraseTransition(id:string,change:()=>void,back=false){
 const doc=document as Document&{startViewTransition?:(update:()=>void)=>{finished:Promise<void>}};
 let committed=false;
 const update=()=>{if(committed)return;committed=true;flushSync(change);const target=back?document.querySelector<HTMLElement>(`[data-phrase-id="${CSS.escape(id)}"]`):document.querySelector<HTMLElement>('main h1');target?.focus({preventScroll:true})};
 if(!doc.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){update();return}
 try{const result=doc.startViewTransition(update);void result.finished.catch(()=>{})}catch{update()}
}
export function phraseTransitionName(id:string){return `phrase-${Array.from(id,char=>char.codePointAt(0)!.toString(16)).join('-')}`}
