import { SeriesFormData } from '../types/series';
import { cardBody, parseCard, parseTags, toSlug } from './markdown';
import { normalizeImdb } from './movieMarkdown';

// Имя файла: название латиницей и номер сезона — lazarus-s1
export function seriesSlug(title: string, season: string): string {
  const base = toSlug(title);
  const n = season.trim().replace(/\D/g, '');
  return base ? (n ? `${base}-s${n}` : base) : '';
}

export function serializeSeries(data: SeriesFormData): string {
  const originalTitle = data.original_title.trim();
  const fm = [
    '---',
    `title: ${data.title}`,
    originalTitle && originalTitle !== data.title ? `original_title: ${originalTitle}` : null,
    `season: ${data.season.trim()}`,
    data.creator.trim() ? `creator: ${data.creator.trim()}` : null,
    data.year.trim()    ? `year: ${data.year.trim()}`       : null,
    data.imdb.trim()    ? `imdb: ${normalizeImdb(data.imdb)}` : null,
    data.tags.length    ? `tags: ${data.tags.join(', ')}`   : null,
    data.rating         ? `rating: ${data.rating}`          : null,
    data.abandoned      ? 'abandoned: true'                 : null,
    data.date_started   ? `date_started: ${data.date_started}` : null,
    data.date_finished  ? `date_finished: ${data.date_finished}` : null,
    data.where_watched.trim() ? `where_watched: ${data.where_watched.trim()}` : null,
    data.poster ? `poster: ${data.poster}` : null,
    '---',
  ].filter(Boolean).join('\n');

  return `${fm}\n\n${cardBody(data.summary, data.review)}`;
}

export function parseSeries(raw: string, slug: string): SeriesFormData {
  const { fm, summary, review } = parseCard(raw);
  return {
    slug,
    title: fm.title ?? '',
    original_title: fm.original_title ?? '',
    season: fm.season ?? '',
    creator: fm.creator ?? '',
    year: fm.year ?? '',
    imdb: fm.imdb ?? '',
    tags: parseTags(fm.tags),
    rating: fm.rating ? parseFloat(fm.rating) || 0 : 0,
    abandoned: fm.abandoned === 'true',
    date_started: fm.date_started ?? '',
    date_finished: fm.date_finished ?? '',
    where_watched: fm.where_watched ?? '',
    poster: fm.poster ?? '',
    summary,
    review,
  };
}
