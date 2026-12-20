import { Language, t } from '../services/i18n';
import { SeriesFormData } from '../types/series';
import { undatedBg, yearBg } from './theme';

export type SeriesSection = {
  kind: 'year' | 'undated';
  year: string;
  data: SeriesFormData[];
  backgroundColor: string;
};

const byTitle = (a: SeriesFormData, b: SeriesFormData) =>
  a.title.localeCompare(b.title, 'ru') || (parseInt(a.season) || 0) - (parseInt(b.season) || 0);

// Сезоны по году, когда их досмотрели, свежие сверху; без даты — отдельной секцией в конце
export function buildSeriesSections(items: SeriesFormData[]): SeriesSection[] {
  const dated = items
    .filter(s => s.date_finished)
    .sort((a, b) => b.date_finished.localeCompare(a.date_finished) || byTitle(a, b));

  const map = new Map<string, SeriesFormData[]>();
  for (const item of dated) {
    const year = item.date_finished.slice(0, 4);
    if (!map.has(year)) map.set(year, []);
    map.get(year)!.push(item);
  }
  const sections: SeriesSection[] = Array.from(map.entries()).map(([year, data], i) => ({
    kind: 'year',
    year,
    data,
    backgroundColor: yearBg(i),
  }));

  const undated = items.filter(s => !s.date_finished).sort(byTitle);
  if (undated.length > 0) {
    sections.push({ kind: 'undated', year: 'undated', data: undated, backgroundColor: undatedBg() });
  }
  return sections;
}

export function seasonLabel(item: SeriesFormData, language: Language): string {
  return item.season ? t(language, 'series.seasonN').replace('{n}', item.season) : '';
}

// «Сезон 2 · Harlan Coben, 2025»
export function seriesSubtitle(item: SeriesFormData, language: Language): string {
  const who = [item.creator, item.year].filter(Boolean).join(', ');
  return [seasonLabel(item, language), who].filter(Boolean).join(' · ');
}

// Ключ перевода ошибки или null: обязательны название, сезон и дата, когда досмотрели.
// requireDate = false для старых сезонов «Без даты»: их можно править, не придумывая дату.
export function validateSeries(item: SeriesFormData, requireDate = true): string | null {
  if (!item.title.trim() || !item.season.trim()) return 'series.validationError';
  if (requireDate && !item.date_finished) return 'series.validationDate';
  return null;
}
