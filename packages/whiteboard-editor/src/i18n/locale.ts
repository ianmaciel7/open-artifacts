
/** The editor language is local to this page. Only interface labels go through the dictionary. */
import {
  dictionaryFor as sharedDictionaryFor, formatLabel, languageDirection, languages as sharedLanguages, matchLanguage as sharedMatchLanguage,
  readEditorLanguage, type EditorLanguage, type LanguageRequest,
} from '@openhandoff/ui/language';
export { formatLabel, languageDirection, type EditorLanguage as Dictionary, type LanguageRequest, type Messages } from '@openhandoff/ui/language';

/** The whiteboard ships Yoruba on top of the shared set. */
export const languages = [...sharedLanguages, 'yo'] as const;
export type Language = (typeof languages)[number];

export function matchLanguage(tag: string): Language | undefined {
  return sharedMatchLanguage<Language>(tag, languages);
}

export function dictionaryFor(
  request: LanguageRequest,
  read: (language: Language, signal: AbortSignal) => Promise<unknown>,
  timeout?: number,
): Promise<EditorLanguage> {
  return sharedDictionaryFor<Language>(request, read, timeout, languages);
}

let current: EditorLanguage = { lang: 'en', messages: {} };

/** Default names only. A page renamed by its author keeps its spelling. */
export function unnamedPageLabel(number: string | number): string {
  return current.lang === 'pt-BR' ? `Página ${number}` : uiFormat`Page ${number}`;
}

export function defaultAgentLabel(): string {
  return current.lang === 'pt-BR' ? 'Agente' : 'Agent';
}

export function uiText(key: string): string {
  return formatLabel(current.messages, key);
}

export function uiFormat(parts: TemplateStringsArray, ...values: unknown[]): string {
  const key = parts.reduce((text, part, index) => text + '{' + index + '}' + part);
  return formatLabel(current.messages, key, values);
}

export async function loadLanguage(): Promise<void> {
  const host = (window as Window & { openHandoffWhiteboardLanguage?: LanguageRequest['host'] }).openHandoffWhiteboardLanguage;
  current = await readEditorLanguage(host, languages);
  document.documentElement.lang = current.lang;
  document.documentElement.dir = languageDirection(current.lang);
  document.title = uiText('Whiteboard');
}
