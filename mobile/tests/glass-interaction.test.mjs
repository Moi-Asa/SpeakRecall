import test from 'node:test';
import assert from 'node:assert/strict';
import {allowGlassLayer,createScrollLock,dismissSheet,dockIndex} from '../../shared/glassInteraction.ts';

test('sheet drag requires intentional downward distance or velocity, never horizontal scrolling',()=>{
 assert.equal(dismissSheet(0,71,0),false);assert.equal(dismissSheet(0,72,0),true);
 assert.equal(dismissSheet(0,20,.8),true);assert.equal(dismissSheet(0,10,2),false);
 assert.equal(dismissSheet(100,80,1),false);assert.equal(dismissSheet(0,-100,1),false);
});
test('nested glass surfaces reserve at most one active blur layer',()=>{
 assert.equal(allowGlassLayer(true,false),true);assert.equal(allowGlassLayer(true,true),false);
 assert.equal(allowGlassLayer(false,false),false);assert.equal(allowGlassLayer(true,false,false),false);
});
test('dock highlight never selects an invalid geometry index',()=>{
 assert.equal(dockIndex(-1,3),0);assert.equal(dockIndex(9,3),2);assert.equal(dockIndex(NaN,3),0);
 assert.equal(dockIndex(2,0),0);assert.equal(dockIndex(1.9,3),1);
});
test('nested sheet dismissal restores body scroll only after every dialog closes',()=>{
 const style={overflow:'auto'},lock=createScrollLock(style),outer=lock(),inner=lock();
 assert.equal(style.overflow,'hidden');outer();assert.equal(style.overflow,'hidden');outer();assert.equal(style.overflow,'hidden');inner();assert.equal(style.overflow,'auto');
 const again=lock();assert.equal(style.overflow,'hidden');again();assert.equal(style.overflow,'auto');
});
