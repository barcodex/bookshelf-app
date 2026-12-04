import en from '../locales/en.json';
import ru from '../locales/ru.json';
import de from '../locales/de.json';
import fr from '../locales/fr.json';
import es from '../locales/es.json';
import it from '../locales/it.json';

export type Language = 'en' | 'ru' | 'de' | 'fr' | 'es' | 'it';

const translations: Record<Language, any> = {
  en, ru, de, fr, es, it
};

const languageNames: Record<Language, string> = {
  en: 'English',
  ru: 'Русский',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
};

export function getNestedValue(obj: any, path: string): string {
  return path.split('.').reduce((current, prop) => current?.[prop], obj) ?? path;
}

export function t(language: Language, key: string): string {
  const translation = translations[language];
  return getNestedValue(translation, key);
}

export function getLanguageName(language: Language): string {
  return languageNames[language];
}

const intlLocales: Record<Language, string> = {
  en: 'en-US',
  ru: 'ru-RU',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES',
  it: 'it-IT',
};

export function toIntlLocale(language: Language): string {
  return intlLocales[language];
}

export const languageList: Language[] = ['en', 'ru', 'de', 'fr', 'es', 'it'];

// «48 аудио», «2 бумажные», «1 книга»: форма слова по правилам языка (Intl.PluralRules).
// В переводах ключ — объект с формами one/few/many/other (нет нужной формы — берётся other)
// или просто строка, если склонять не нужно («Концертов: {count}»). Число подставляется в {n} или {count}
export function pluralCount(language: Language, key: string, n: number): string {
  let form = 'other';
  try { form = new Intl.PluralRules(toIntlLocale(language)).select(n); } catch {}
  const value = key.split('.').reduce((cur: any, k) => cur?.[k], translations[language]);
  const text = typeof value === 'string' ? value
    : typeof value === 'object' && value ? (value[form] ?? value.other ?? key)
    : key;
  return text.replace('{n}', String(n)).replace('{count}', String(n));
}
