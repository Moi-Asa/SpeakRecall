import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {designTokens as tokens, designCssVariables} from '../../shared/designTokens.ts';

const luminance=hex=>{
 const channels=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
 return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
};
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)};
test('small text and semantic feedback retain AA contrast across shared surfaces',()=>{
 const c=tokens.colors;
 for(const surface of [c.background,c.surface,c.input,c.pressed])
  for(const text of [c.text,c.muted,c.error,c.perfect,c.good,c.bad])assert.ok(contrast(text,surface)>=4.5,`${text} on ${surface}`);
 assert.ok(contrast(c.background,c.primaryPressed)>=4.5);
 assert.ok(contrast(c.error,c.errorSurface)>=4.5);
 assert.ok(contrast(c.controlBorder,c.input)>=3);
 assert.ok(contrast(c.focus,c.surface)>=3);
 assert.ok(tokens.control.minimum>=44);
});
test('generated Web tokens match the native source of truth',()=>{
 const css=readFileSync(new URL('../../frontend/src/design-tokens.css',import.meta.url),'utf8');
 for(const [key,value] of Object.entries(designCssVariables))assert.ok(css.includes(`${key}: ${value};`),key);
});
