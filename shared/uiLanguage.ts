import english from './uiEnglish.ts';
export type UiLanguage = 'ja' | 'en';
export const UI_LANGUAGE_KEY = 'speakrecall.ui-language';
export function parseUiLanguage(value: unknown): UiLanguage { return value === 'en' ? 'en' : 'ja'; }
export function translateUi(text: string, language: UiLanguage, values: Record<string,string|number> = {}): string {
  const result=language === 'en' ? english[text] ?? text : text;
  return result.replace(/\{([a-zA-Z]+)\}/g,(match,key)=>key in values?String(values[key]):match);
}
export function createUiLanguageStore(initial: unknown = 'ja') {
  let language = parseUiLanguage(initial);
  const listeners = new Set<() => void>();
  return {
    get: () => language,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    set(value: UiLanguage) { const next=parseUiLanguage(value); if(next===language)return;language=next;listeners.forEach(listener=>listener()); },
  };
}
