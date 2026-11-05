export type Rect={left:number;right:number;top:number;bottom:number}
export type MenuBounds={left:number;right:number;top:number;bottom:number}
const GAP=4,PADDING=8
export function menuPlacement(anchor:Rect,size:{width:number;height:number},bounds:MenuBounds){
 const leftEdge=bounds.left+PADDING,rightEdge=Math.max(leftEdge,bounds.right-PADDING)
 const topEdge=bounds.top+PADDING,bottomEdge=Math.max(topEdge,bounds.bottom-PADDING)
 const width=Math.min(size.width,Math.max(0,rightEdge-leftEdge))
 const below=Math.max(0,bottomEdge-Math.max(topEdge,anchor.bottom+GAP))
 const above=Math.max(0,Math.min(bottomEdge,anchor.top-GAP)-topEdge)
 const side=below>=size.height||below>=above?'bottom':'top'
 const maxHeight=side==='bottom'?below:above
 const height=Math.min(size.height,maxHeight)
 const top=side==='bottom'?Math.min(bottomEdge-height,Math.max(topEdge,anchor.bottom+GAP)):Math.max(topEdge,Math.min(bottomEdge,anchor.top-GAP)-height)
 return {left:Math.max(leftEdge,Math.min(anchor.right-width,rightEdge-width)),top,width,maxHeight,side}
}
