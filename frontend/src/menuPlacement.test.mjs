import test from 'node:test'
import assert from 'node:assert/strict'
import {menuPlacement} from './menuPlacement.ts'
const viewport={left:0,top:0,right:320,bottom:580}
const anchor=(top,left=276)=>({left,right:left+44,top,bottom:top+44})
for(const [name,rect,side] of [['first',anchor(100),'bottom'],['middle',anchor(280),'bottom'],['last',anchor(530),'top']])test(`${name} row stays above bottom navigation`,()=>{const p=menuPlacement(rect,{width:180,height:178},viewport);assert.equal(p.side,side);assert.ok(p.left>=8&&p.left+p.width<=312);assert.ok(p.top>=8&&p.top+Math.min(178,p.maxHeight)<=572)})
test('very short viewport limits menu height for internal scrolling',()=>{const p=menuPlacement(anchor(80),{width:180,height:500},{...viewport,bottom:180});assert.ok(p.maxHeight<500);assert.ok(p.top>=8&&p.top+p.maxHeight<=172)})
test('visual viewport offsets and left edge are respected',()=>{const p=menuPlacement(anchor(240,-30),{width:180,height:178},{left:10,top:200,right:310,bottom:600});assert.equal(p.left,18);assert.ok(p.top>=208)})
test('narrow viewport clamps width',()=>{const p=menuPlacement(anchor(40,0),{width:180,height:178},{left:0,top:0,right:150,bottom:400});assert.equal(p.width,134);assert.equal(p.left,8)})
