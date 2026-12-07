import { BookFormData, BookMedia } from '../types/book';

// Таблица транслитерации для авто-генерации slug
const TRANSLIT: Record<string, string> = {
  а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'yo', ж:'zh', з:'z',
  и:'i', й:'y', к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r',
  с:'s', т:'t', у:'u', ф:'f', х:'kh', ц:'ts', ч:'ch', ш:'sh',
  щ:'shch', ъ:'', ы:'y', ь:'', э:'e', ю:'yu', я:'ya',
  ß:'ss', æ:'ae', œ:'oe', ø:'o', ł:'l',
};

// Латиница с диакритикой теряет знак: é → e, ü → u, ñ → n
const stripAccent = (c: string) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function toSlug(text: string): string {
  return text
    .toLowerCase()
    .split('')
    .map(c => TRANSLIT[c] ?? (/^[a-z0-9]$/.test(stripAccent(c)) ? stripAccent(c) : '-'))
    .join('')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function autoSlug(author: string, title: string): string {
  const lastName = author.trim().split(/\s+/).pop() ?? author;
  return [lastName, title]
    .map(toSlug)
    .filter(Boolean)
    .join('-');
}

export function serialize(data: BookFormData): string {
  const fm = [
    '---',
    `title: ${data.title}`,
    `original_title: ${data.original_title || data.title}`,
    `author: ${data.author}`,
    `year: ${data.year}`,
    `original_language: ${data.original_language}`,
    data.media            ? `media: ${data.media}`                    : null,
    data.source           ? `source: ${data.source}`                  : null,
    data.tags.length      ? `tags: ${data.tags.join(', ')}`           : null,
    data.rating           ? `rating: ${data.rating}`                  : null,
    `date_started: ${data.date_started}`,
    // Брошенная книга хранит date_abandoned вместо date_finished
    data.date_abandoned && !data.date_finished ? null : `date_finished: ${data.date_finished}`,
    data.date_abandoned   ? `date_abandoned: ${data.date_abandoned}`  : null,
    data.date_abandoned && data.abandoned_at ? `abandoned_at: ${data.abandoned_at}` : null,
    data.cover            ? `cover: ${data.cover}`                    : null,
    '---',
  ].filter(Boolean).join('\n');

  return `${fm}\n\n${cardBody(data.summary, data.review)}`;
}

// Тело карточки любого раздела: «Резюме» и «Отзыв»; у концертов между ними может быть «Сет-лист»
export function cardBody(summary: string, review: string, setlist = ''): string {
  const set = setlist.trim() ? `## Сет-лист\n\n${setlist.trim()}\n\n` : '';
  return `## Резюме\n\n${summary}\n\n${set}## Отзыв\n\n${review}\n`;
}

export interface ParsedCard {
  fm: Record<string, string>;
  summary: string;
  review: string;
  setlist: string;   // раздел «Сет-лист» (концерты), внутри может быть «### Бис»
}

export function parseCard(raw: string): ParsedCard {
  const parts = raw.split(/^---$/m);
  if (parts.length < 3) throw new Error('Некорректный формат файла');

  const fmLines = parts[1].trim().split('\n');
  const fm: Record<string, string> = {};
  for (const line of fmLines) {
    const i = line.indexOf(':');
    if (i === -1) continue;
    fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }

  const body = parts.slice(2).join('---');
  const summaryMatch = body.match(/##[ \t]+Резюме[ \t]*\n([\s\S]*?)(?=\n##(?!#)|$)/);
  const reviewMatch = body.match(/##[ \t]+Отзыв[ \t]*\n([\s\S]*?)(?=\n##(?!#)|$)/);
  const setlistMatch = body.match(/##[ \t]+Сет-лист[ \t]*\n([\s\S]*?)(?=\n##(?!#)|$)/);

  return {
    fm,
    summary: summaryMatch ? summaryMatch[1].trim() : '',
    review: reviewMatch ? reviewMatch[1].trim() : '',
    setlist: setlistMatch ? setlistMatch[1].trim() : '',
  };
}

// Переносит в новый текст карточки строки frontmatter из старого текста, которых приложение
// не знает (keep решает, какие ключи оставить). Так поле, добавленное в карточку вручную или
// более новой версией приложения, не пропадает при сохранении из приложения.
export function carryOverFrontmatter(
  original: string,
  serialized: string,
  keep: (key: string) => boolean,
): string {
  const parts = original.split(/^---$/m);
  if (parts.length < 3) return serialized;
  const present = new Set(Object.keys(parseCard(serialized).fm));
  const extra = parts[1].trim().split('\n').filter(line => {
    const i = line.indexOf(':');
    if (i === -1) return false;
    const key = line.slice(0, i).trim();
    return key !== '' && !present.has(key) && keep(key);
  });
  if (extra.length === 0) return serialized;
  // Вставляем перед закрывающим «---» frontmatter
  const close = serialized.indexOf('\n---', 3);
  if (close === -1) return serialized;
  return `${serialized.slice(0, close)}\n${extra.join('\n')}${serialized.slice(close)}`;
}

export function parseTags(value: string | undefined): string[] {
  return value ? value.split(',').map(t => t.trim()).filter(Boolean) : [];
}

export function parse(raw: string, slug: string): BookFormData {
  const { fm, summary, review } = parseCard(raw);
  return {
    slug,
    title: fm.title ?? '',
    original_title: fm.original_title ?? '',
    author: fm.author ?? '',
    year: fm.year ?? '',
    original_language: fm.original_language ?? 'ru',
    media: (fm.media ?? '') as BookMedia,
    source: fm.source ?? '',
    tags: parseTags(fm.tags),
    rating: fm.rating ? parseFloat(fm.rating) || 0 : 0,
    date_started: fm.date_started ?? '',
    date_finished: fm.date_finished ?? '',
    date_abandoned: fm.date_abandoned ?? '',
    abandoned_at: fm.abandoned_at ?? '',
    cover: fm.cover ?? '',
    summary,
    review,
  };
}
