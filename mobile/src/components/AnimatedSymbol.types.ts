import type {ReactNode} from 'react';
import type {SFSymbol} from 'expo-symbols';
export type AnimatedSymbolProps={name:SFSymbol;size:number;color:string;effect:'draw'|'breathe';weight?:'regular'|'semibold'|'bold';delay?:number;fallback:ReactNode};
