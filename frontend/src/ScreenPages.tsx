import {useLayoutEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'

// CSS columns paginate unusually long content; no fields or errors are clipped.
export default function ScreenPages({children,paginate=true}:{children:ReactNode;paginate?:boolean}){
 const viewport=useRef<HTMLDivElement>(null),flow=useRef<HTMLDivElement>(null)
 const [layout,setLayout]=useState({width:0,pages:1}),[page,setPage]=useState(0)
 useLayoutEffect(()=>{
  if(!paginate)return
  const box=viewport.current,content=flow.current
  if(!box||!content)return
  let frame=0
  const measure=()=>{
   const width=box.clientWidth
   content.style.columnWidth=`${width}px`
   content.style.width=`${width}px`
   const pages=Math.max(1,Math.ceil((content.scrollWidth+16)/(width+16)))
   setLayout(old=>old.width===width&&old.pages===pages?old:{width,pages})
   setPage(old=>Math.min(old,pages-1))
  }
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure)}
  const resize=new ResizeObserver(schedule);resize.observe(box)
  const mutation=new MutationObserver(schedule);mutation.observe(content,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['open','class']})
  measure()
  return()=>{cancelAnimationFrame(frame);resize.disconnect();mutation.disconnect()}
 },[paginate])
 return <div className={`screen-pages ${paginate?'':'screen-fit'}`}><div className="screen-viewport" ref={viewport}><div ref={flow} className="screen-flow" style={paginate?{transform:`translateX(${-page*(layout.width+16)}px)`}:undefined} onFocusCapture={e=>{
  if(!paginate)return
  const box=viewport.current;if(!box||!layout.width)return
  const x=e.target.getBoundingClientRect().left-box.getBoundingClientRect().left+page*(layout.width+16)
  setPage(Math.max(0,Math.min(layout.pages-1,Math.floor((x+1)/(layout.width+16)))))
 }}>{children}</div></div>{paginate&&<div className="screen-pagination">{layout.pages>1&&<><button type="button" className="text-button" disabled={page===0} onClick={()=>setPage(page-1)}>← 前へ</button><span role="status">{page+1} / {layout.pages}</span><button type="button" className="text-button" disabled={page===layout.pages-1} onClick={()=>setPage(page+1)}>次へ →</button></>}</div>}</div>
}
