import { SeriesFormData, emptySeries } from '../types/series';
import { createCardCache } from './cardCache';
import { Collection } from './cardsService';
import { parseSeries, serializeSeries } from './seriesMarkdown';

// Сериалы: одна карточка на сезон в папке series/
export const seriesCollection: Collection<SeriesFormData> = {
  folder: 'series',
  parse: parseSeries,
  serialize: serializeSeries,
  cache: createCardCache<SeriesFormData>('bookshelf_series_cache', 'bookshelf_series_commit_sha', emptySeries),
};
