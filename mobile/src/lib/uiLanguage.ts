import {useSyncExternalStore} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {createUiLanguageStore,translateUi,UI_LANGUAGE_KEY} from '../../../shared/uiLanguage.ts';
import type {UiLanguage} from '../../../shared/uiLanguage.ts';
const store=createUiLanguageStore();let selected=false;let loaded=false;
export async function loadUiLanguage(){if(loaded)return;loaded=true;try{const saved=await AsyncStorage.getItem(UI_LANGUAGE_KEY);if(!selected)store.set(saved==='en'?'en':'ja')}catch{/* Default to Japanese. */}}
export function setUiLanguage(language:UiLanguage){selected=true;store.set(language);void AsyncStorage.setItem(UI_LANGUAGE_KEY,language).catch(()=>{});}
export function uiText(text:string,values?:Record<string,string|number>){return translateUi(text,store.get(),values)}
export function useUiLanguage(){return {language:useSyncExternalStore(store.subscribe,store.get,()=> 'ja' as const),setLanguage:setUiLanguage}}

export function uiLocale(){return store.get()==='en'?'en-US':'ja-JP'}
