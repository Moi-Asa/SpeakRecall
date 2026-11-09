// Preserve the layout and move only far enough to expose the focused input.
export function keyboardLift(bottom:number,visibleBottom:number,currentLift=0,gap=8){
 return Math.max(0,Math.round(bottom+currentLift-visibleBottom+gap))
}
export function keyboardVisible(layoutHeight:number,visibleHeight:number,editing:boolean){
 return editing&&layoutHeight-visibleHeight>140
}
