import {useSyncExternalStore} from 'react';
import {createUiLanguageStore,translateUi,UI_LANGUAGE_KEY} from '../../shared/uiLanguage.ts';
import type {UiLanguage} from '../../shared/uiLanguage.ts';
let saved:unknown='ja';try{saved=localStorage.getItem(UI_LANGUAGE_KEY)}catch{/* Preference storage is optional. */}
const store=createUiLanguageStore(saved);
export function setUiLanguage(language:UiLanguage){store.set(language);try{localStorage.setItem(UI_LANGUAGE_KEY,language)}catch{/* Keep this session usable. */}document.documentElement.lang=language;}
export function uiText(text:string,values?:Record<string,string|number>){return translateUi(text,store.get(),values)}
export function useUiLanguage(){return {language:useSyncExternalStore(store.subscribe,store.get,()=> 'ja' as const),setLanguage:setUiLanguage}}
if(typeof document!=='undefined')document.documentElement.lang=store.get();

export function uiLocale(){return store.get()==='en'?'en-US':'ja-JP'}
