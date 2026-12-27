import { BookFormData } from '../types/book';
import { booksCache } from './booksCache';
import { Collection, LoadProgress, applyUpdate, loadAll, saveCard } from './cardsService';
import { parse, serialize } from './markdown';
import { Settings } from './storage';

export type { LoadProgress } from './cardsService';
export { todayIso } from './cardsService';

export const booksCollection: Collection<BookFormData> = {
  folder: 'books',
  parse,
  serialize,
  cache: booksCache,
};

export function loadAllBooks(settings: Settings, onProgress?: (p: LoadProgress) => void): Promise<BookFormData[]> {
  return loadAll(booksCollection, settings, onProgress);
}

export function applyIncrementalUpdate(settings: Settings, oldSha: string, newSha: string): Promise<void> {
  return applyUpdate(booksCollection, settings, oldSha, newSha);
}

// Сохраняет существующую карточку и обновляет кэш. base — карточка до правки: поля, которые
// не меняли, берутся из файла на GitHub. Возвращает то, что записано
export async function saveBook(settings: Settings, book: BookFormData, base?: BookFormData): Promise<BookFormData> {
  return (await saveCard(booksCollection, settings, book, base)).item;
}
