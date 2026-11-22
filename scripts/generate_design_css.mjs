import {writeFileSync} from 'node:fs';
import {designCssVariables} from '../shared/designTokens.ts';
const css='/* Generated from shared/designTokens.ts. Run node scripts/generate_design_css.mjs. */\n:root {\n'+Object.entries(designCssVariables).map(([key,value])=>`  ${key}: ${value};`).join('\n')+'\n}\n';
writeFileSync(new URL('../frontend/src/design-tokens.css',import.meta.url),css);
