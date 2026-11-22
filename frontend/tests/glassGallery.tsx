import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import GlassButton from '../src/GlassButton';
import GlassSheet from '../src/GlassSheet';
import LiquidDock from '../src/LiquidDock';
import {MotionText,AmbientResponse} from '../src/MotionText';
import '../src/index.css';
import '../src/App.css';
window.fetch=async()=>{throw Error('Gallery forbids network access')};
export function Gallery(){
 const [reduced,setReduced]=useState(false),[selected,setSelected]=useState(0),[calls,setCalls]=useState(0),[saved,setSaved]=useState(0),[busy,setBusy]=useState(false),[sheet,setSheet]=useState(false),[nested,setNested]=useState(false),[text,setText]=useState('Preview phrase'),[ambient,setAmbient]=useState(0);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[]);
 function cancel(){if(timer.current)clearTimeout(timer.current);timer.current=null;setBusy(false)}
 function save(){if(timer.current)return;setBusy(true);timer.current=setTimeout(()=>{timer.current=null;setBusy(false);setSaved(value=>value+1)},800)}
 return <main className="component-gallery glass-preview" data-reduce-motion={reduced}>
  <h1>Liquid Glass</h1><p>ASA-94 · Preview only · No network</p>
  <label><input type="checkbox" checked={reduced} onChange={event=>setReduced(event.target.checked)}/>Reduce Motion preview</label>
  <section><h2>GlassButton</h2><GlassButton description="Press responds immediately" onClick={()=>setCalls(value=>value+1)}>Normal</GlassButton><GlassButton primary onClick={()=>{setCalls(value=>value+1);setAmbient(value=>value+1)}}>Primary</GlassButton><GlassButton disabled onClick={()=>setCalls(value=>value+1000)}>Disabled</GlassButton><GlassButton loading onClick={()=>setCalls(value=>value+1000)}>Loading</GlassButton><GlassButton error="Preview error. No request was sent." onClick={()=>setCalls(value=>value+1)}>Try again</GlassButton><p role="status">Actions: {calls}</p></section>
  <section style={{position:'relative'}}><AmbientResponse signal={ambient}/><MotionText transitionKey={saved} live>Saved: {saved}</MotionText><GlassButton loading={busy} onClick={save}>Simulate save</GlassButton><GlassButton disabled={!busy} onClick={cancel}>Cancel save</GlassButton></section>
  <section><h2>LiquidDock</h2><LiquidDock embedded selected={selected} label="Preview navigation" items={['Review','Add','Phrases'].map((label,i)=>({id:label,label,onSelect:()=>setSelected(i)}))}/><p role="status">Selected: {['Review','Add','Phrases'][selected]}</p></section>
  <section><h2>GlassSheet</h2><GlassButton onClick={()=>setSheet(true)}>Open sheet</GlassButton></section>
  <GlassSheet open={sheet} title="Edit preview" onClose={()=>setSheet(false)} reduceMotion={reduced}><div className="field"><label htmlFor="preview-phrase">Preview phrase</label><input id="preview-phrase" value={text} onChange={event=>setText(event.target.value)}/></div><GlassButton onClick={()=>{setSaved(value=>value+1);setSheet(false)}}>Save preview</GlassButton><GlassButton onClick={()=>setNested(true)}>Open nested sheet</GlassButton><GlassSheet open={nested&&sheet} title="Nested preview" reduceMotion={reduced} onClose={()=>setNested(false)}><p>Only the top panel is interactive.</p><GlassButton onClick={()=>setNested(false)}>Done</GlassButton></GlassSheet></GlassSheet>
 </main>;
}
createRoot(document.getElementById('root')!).render(<Gallery/>);
