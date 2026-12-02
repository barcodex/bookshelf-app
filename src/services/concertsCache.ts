import { ConcertFormData, emptyConcert } from '../types/concert';
import { createCardCache } from './cardCache';

// Ключи с «_v2»: старые версии приложения дописывали в кэш kind: 'concert' стендапам,
// загруженным до появления поля kind, и сверка по SHA их не обновляла. Новый ключ — разовая перезагрузка.
export const concertsCache = createCardCache<ConcertFormData>(
  'bookshelf_concerts_cache_v2',
  'bookshelf_concerts_commit_sha_v2',
  emptyConcert,
);
