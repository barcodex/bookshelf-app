// Обмен карточками между дневниками: экспорт обезличенных карточек в JSON и импорт в свой репозиторий.
// Формат файла описан в docs/export-format.md.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { booksCollection } from './booksService';
import { Collection, cardContent, loadAll } from './cardsService';
import { concertsCollection } from './concertsService';
import { CommitFile, GitHubError, commitFiles, getFile, getLatestCommitSha } from './github';
import { blobToBase64, cacheImage, imagePath, imagesSupported, loadImageBlob } from './images';
import { cardBody, parseCard, toSlug } from './markdown';
import { moviesCollection } from './moviesService';
import { seriesCollection } from './seriesService';
import { Settings } from './storage';
import { exhibitionsSection, lecturesSection, theatreSection } from '../utils/eventSections';
import { SectionId } from '../utils/sections';

export const EXPORT_FORMAT = 'culture-diary-export';
// 1 — только JSON; 2 — ZIP с cards.json и обложками/афишами (cards[].image)
export const EXPORT_VERSION = 2;
export const ARCHIVE_CARDS = 'cards.json';

export interface ExportedCard {
  section: string;                 // папка в репозитории: books, movies, series, concerts, theatre, exhibitions, lectures
  slug: string;                    // имя файла без .md
  fields: Record<string, string>;  // фронтматтер без личных полей, значения как в .md
  summary: string;                 // текст раздела «Резюме» (markdown)
  setlist?: string;                // раздел «Сет-лист» у концертов (markdown); у остальных нет
  image?: string;                  // путь обложки или афиши внутри ZIP: images/<папка>/<slug>/<имя>
}

// Карточка из прочитанного файла: картинка уже вынута из архива
export interface ImportedCard extends ExportedCard {
  imageData?: Uint8Array;
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exported_at: string;
  cards: ExportedCard[];
}

type AnyCard = { slug: string; [key: string]: unknown };

export interface ExchangeSection {
  id: SectionId;
  folder: string;
  collection: Collection<any>;
  personal: string[];                                 // поля, которые не уходят из дневника в fields
  imageField: 'cover' | 'poster';                     // обложка или афиша: едет в архиве отдельным файлом
  matchKeys: (fm: Record<string, string>) => string[]; // как узнать ту же карточку под другим именем файла
  date: (fm: Record<string, string>) => string;       // дата для фильтра по году
  title: (fm: Record<string, string>) => string;
}

// Оценка и отзыв личные везде; в карточке их нет в fields, а «Отзыв» не экспортируется вовсе
const COMMON_PERSONAL = ['rating'];

const key = (...parts: (string | undefined)[]) =>
  parts.every(p => p && p.trim()) ? parts.map(p => toSlug(p!)).join('|') : '';
const keys = (...list: string[]) => [...new Set(list.filter(Boolean))];

const eventSection = (id: SectionId, s: typeof theatreSection): ExchangeSection => ({
  id,
  folder: s.collection.folder,
  collection: s.collection,
  // Афиша едет файлом в архиве, а не строкой в fields
  personal: [...COMMON_PERSONAL, 'poster'],
  imageField: 'poster',
  matchKeys: fm => keys(key(fm.title, fm.date_attended), key(fm.original_title, fm.date_attended)),
  date: fm => fm.date_attended ?? '',
  title: fm => fm.title ?? '',
});

export const exchangeSections: ExchangeSection[] = [
  {
    id: 'books',
    folder: booksCollection.folder,
    collection: booksCollection,
    // Даты чтения, носитель и источник у каждого свои; обложка едет файлом в архиве
    personal: [...COMMON_PERSONAL, 'media', 'source', 'date_started', 'date_finished', 'date_abandoned', 'abandoned_at', 'cover'],
    imageField: 'cover',
    matchKeys: fm => keys(key(fm.author, fm.title), key(fm.author, fm.original_title)),
    date: fm => fm.date_finished || fm.date_abandoned || fm.date_started || '',
    title: fm => [fm.author, fm.title].filter(Boolean).join(' — '),
  },
  {
    id: 'films',
    folder: moviesCollection.folder,
    collection: moviesCollection,
    // Когда и где смотрел и «не досмотрено» — личное. Постер едет файлом в архиве, свои фото (images) личные
    personal: [...COMMON_PERSONAL, 'abandoned', 'date_watched', 'where_watched', 'poster', 'images'],
    imageField: 'poster',
    matchKeys: fm => keys(
      fm.imdb?.match(/tt\d{5,}/)?.[0] ?? '',
      key(fm.title, fm.year),
      key(fm.original_title, fm.year),
    ),
    date: fm => fm.date_watched ?? '',
    title: fm => [fm.title, fm.year && `(${fm.year})`].filter(Boolean).join(' '),
  },
  {
    id: 'series',
    folder: seriesCollection.folder,
    collection: seriesCollection,
    // Даты, место просмотра и «не досмотрено» — личное, как у фильмов
    personal: [...COMMON_PERSONAL, 'abandoned', 'date_started', 'date_finished', 'where_watched', 'poster'],
    imageField: 'poster',
    // IMDb общий у всех сезонов, поэтому ключ всегда вместе с номером сезона
    matchKeys: fm => keys(
      key(fm.imdb?.match(/tt\d{5,}/)?.[0], fm.season),
      key(fm.title, fm.season),
      key(fm.original_title, fm.season),
    ),
    date: fm => fm.date_finished ?? '',
    title: fm => [fm.title, fm.season && `S${fm.season}`].filter(Boolean).join(' '),
  },
  eventSection('theatre', theatreSection),
  eventSection('exhibitions', exhibitionsSection),
  eventSection('lectures', lecturesSection),
  {
    id: 'concerts',
    folder: concertsCollection.folder,
    collection: concertsCollection,
    personal: [...COMMON_PERSONAL, 'poster'],
    imageField: 'poster',
    matchKeys: fm => keys(key(fm.artist, fm.date_attended)),
    date: fm => fm.date_attended ?? '',
    title: fm => fm.artist ?? '',
  },
];

export const sectionByFolder = (folder: string) => exchangeSections.find(s => s.folder === folder);

// Карточки раздела: из кэша, а если его ещё нет — загрузка папки
export async function loadSection(section: ExchangeSection, settings: Settings): Promise<AnyCard[]> {
  const cached = await section.collection.cache.get();
  if (cached && cached.length > 0) return cached;
  return loadAll(section.collection, settings);
}

// ── Экспорт ─────────────────────────────────────────────────────────────

export interface ExportEntry {
  card: ExportedCard;
  imageSource?: string;   // путь картинки в своём репозитории
}

const archiveImagePath = (folder: string, slug: string, name: string) => `images/${folder}/${slug}/${name}`;

export function exportCard(section: ExchangeSection, item: AnyCard): ExportEntry {
  const { fm, summary, setlist } = parseCard(section.collection.serialize(item));
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(fm)) {
    if (v && !section.personal.includes(k)) fields[k] = v;
  }
  const card: ExportedCard = { section: section.folder, slug: item.slug, fields, summary };
  if (setlist) card.setlist = setlist;
  const name = fm[section.imageField];
  if (!name || !imagesSupported) return { card };
  card.image = archiveImagePath(section.folder, item.slug, name);
  return { card, imageSource: imagePath(section.folder, item.slug, name) };
}

export function buildExportFile(cards: ExportedCard[]): ExportFile {
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exported_at: new Date().toISOString(), cards };
}

// ZIP: cards.json и картинки. Картинку, которую не удалось скачать, пропускаем вместе со ссылкой на неё
export async function buildExportArchive(
  entries: ExportEntry[],
  settings: Settings,
): Promise<{ zip: Uint8Array; missing: number }> {
  const files: Record<string, Uint8Array> = {};
  let missing = 0;
  const cards = await Promise.all(entries.map(async ({ card, imageSource }) => {
    if (!card.image || !imageSource) return card;
    try {
      const blob = await loadImageBlob(imageSource, settings);
      files[card.image] = new Uint8Array(await blob.arrayBuffer());
      return card;
    } catch {
      missing++;
      const { image, ...rest } = card;
      return rest;
    }
  }));
  files[ARCHIVE_CARDS] = strToU8(JSON.stringify(buildExportFile(cards), null, 2));
  // JPEG уже сжат: архив без сжатия собирается мгновенно и почти не больше
  return { zip: zipSync(files, { level: 0 }), missing };
}

export function exportFileName(ext: 'json' | 'zip', date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `culture-diary-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.${ext}`;
}

// ── Импорт ──────────────────────────────────────────────────────────────

export type ImportErrorCode = 'invalid_json' | 'wrong_format' | 'newer_version' | 'empty';

export class ImportFileError extends Error {
  constructor(public readonly code: ImportErrorCode) {
    super(code);
    this.name = 'ImportFileError';
  }
}

// Значения фронтматтера однострочные: перевод строки внутри значения дописал бы в карточку чужие поля
const oneLine = (v: unknown) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// Только имя файла с картинкой: без папок и «..»
const IMAGE_NAME = /^[A-Za-z0-9][\w.-]*\.(jpe?g|png|webp|gif)$/i;

const isZip = (bytes: Uint8Array) => bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

// Файл обмена: ZIP (версия 2) или JSON (версия 1, а также вставленный текст)
export function readImportFile(bytes: Uint8Array): ImportedCard[] {
  if (!isZip(bytes)) return parseExportFile(strFromU8(bytes));
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: f => f.name === ARCHIVE_CARDS || (f.name.startsWith('images/') && f.originalSize <= MAX_IMAGE_BYTES) });
  } catch {
    throw new ImportFileError('wrong_format');
  }
  const json = files[ARCHIVE_CARDS];
  if (!json) throw new ImportFileError('wrong_format');
  return parseExportFile(strFromU8(json), files);
}

export function parseExportFile(text: string, archive: Record<string, Uint8Array> = {}): ImportedCard[] {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportFileError('invalid_json');
  }
  if (!data || data.format !== EXPORT_FORMAT || !Array.isArray(data.cards)) throw new ImportFileError('wrong_format');
  if (typeof data.version !== 'number' || data.version > EXPORT_VERSION) throw new ImportFileError('newer_version');

  const cards: ImportedCard[] = [];
  for (const raw of data.cards) {
    if (!raw || typeof raw !== 'object' || !raw.fields || typeof raw.fields !== 'object') continue;
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.fields)) {
      const name = k.trim();
      const value = oneLine(v);
      if (/^[a-z_]+$/.test(name) && value) fields[name] = value;
    }
    const card: ImportedCard = {
      section: String(raw.section ?? ''),
      // Имя файла только из безопасных символов: никаких «../» и подпапок
      slug: toSlug(String(raw.slug ?? '')),
      fields,
      summary: typeof raw.summary === 'string' ? raw.summary.trim() : '',
    };
    if (typeof raw.setlist === 'string' && raw.setlist.trim()) card.setlist = raw.setlist.trim();
    // Картинка берётся, только если она действительно лежит в архиве
    const imagePathInZip = typeof raw.image === 'string' ? raw.image : '';
    const imageName = imagePathInZip.split('/').pop() ?? '';
    if (IMAGE_NAME.test(imageName) && archive[imagePathInZip]) {
      card.image = imageName;
      card.imageData = archive[imagePathInZip];
    }
    cards.push(card);
  }
  if (cards.length === 0) throw new ImportFileError('empty');
  return cards;
}

export type Resolution = 'skip' | 'fill' | 'replace';

export interface ImportItem {
  id: string;                 // порядковый номер в файле
  card: ImportedCard;
  section: ExchangeSection | null; // null — раздел неизвестен этой версии приложения
  title: string;
  date: string;
  existing: AnyCard | null;   // своя карточка, с которой совпала импортируемая
  targetSlug: string;
  duplicate: boolean;         // такая же карточка уже встречалась в этом файле
}

const buildRaw = (fm: Record<string, string>, summary: string, review: string, setlist = '') =>
  `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${cardBody(summary, review, setlist)}`;

// Импортируемые поля без личных: даже если их кто-то дописал в файл руками, свои даты и оценку они не перетрут
function sharedFields(section: ExchangeSection, card: ImportedCard): Record<string, string> {
  return Object.fromEntries(Object.entries(card.fields).filter(([k]) => !section.personal.includes(k)));
}

// Сопоставляет карточки файла со своими: по имени файла или по ключевым полям
export function planImport(cards: ImportedCard[], existingBySection: Map<string, AnyCard[]>): ImportItem[] {
  const index = new Map<string, Map<string, AnyCard>>();
  for (const section of exchangeSections) {
    const map = new Map<string, AnyCard>();
    for (const item of existingBySection.get(section.folder) ?? []) {
      map.set(`slug:${item.slug}`, item);
      const { fm } = parseCard(section.collection.serialize(item));
      for (const k of section.matchKeys(fm)) map.set(k, item);
    }
    index.set(section.folder, map);
  }

  const seen = new Set<string>();
  return cards.map((card, i) => {
    const section = sectionByFolder(card.section) ?? null;
    const fields = card.fields;
    let existing: AnyCard | null = null;
    let targetSlug = card.slug;
    if (section) {
      const map = index.get(section.folder)!;
      const candidates = [`slug:${card.slug}`, ...section.matchKeys(fields)];
      existing = candidates.map(k => map.get(k)).find(Boolean) ?? null;
      if (existing) targetSlug = existing.slug;
      if (!targetSlug) targetSlug = `import-${i + 1}`;
    }
    const seenKey = `${card.section}/${targetSlug}`;
    const duplicate = seen.has(seenKey);
    seen.add(seenKey);
    return {
      id: String(i),
      card,
      section,
      title: section ? section.title(fields) || targetSlug : card.slug,
      date: section ? section.date(fields) : '',
      existing,
      targetSlug,
      duplicate,
    };
  });
}

const mergeTags = (a = '', b = '') =>
  [...new Set([...a.split(','), ...b.split(',')].map(t => t.trim()).filter(Boolean))].join(', ');

export interface ImportWrite {
  card: AnyCard;
  image?: { name: string; data: Uint8Array }; // новая обложка или афиша
  removeImage?: string;                       // прежняя картинка, которую заменила новая
}

// Готовит содержимое файла; null — менять нечего
export function resolveItem(item: ImportItem, resolution: Resolution): ImportWrite | null {
  const { section, card, existing } = item;
  if (!section || item.duplicate || resolution === 'skip') return null;
  const incoming = sharedFields(section, card);
  const field = section.imageField;
  const image = card.image && card.imageData ? { name: card.image, data: card.imageData } : undefined;

  if (!existing) {
    if (image) incoming[field] = image.name;
    return { card: section.collection.parse(buildRaw(incoming, card.summary, '', card.setlist), item.targetSlug), image };
  }

  const before = section.collection.serialize(existing);
  const cur = parseCard(before);
  const fm = { ...cur.fm };
  for (const [k, v] of Object.entries(incoming)) {
    if (k === 'tags') fm.tags = mergeTags(fm.tags, v);
    else if (resolution === 'replace' || !fm[k]) fm[k] = v;
  }
  // «Дополнить» ставит картинку, только если своей нет; «Заменить» ставит её и удаляет прежний файл
  const own = cur.fm[field] ?? '';
  const takeImage = image && image.name !== own && (resolution === 'replace' || !own);
  if (takeImage) fm[field] = image.name;
  const summary = card.summary && (resolution === 'replace' || !cur.summary) ? card.summary : cur.summary;
  const setlist = card.setlist && (resolution === 'replace' || !cur.setlist) ? card.setlist : cur.setlist;
  // Отзыв и личные поля остаются своими в любом случае
  const merged = section.collection.parse(buildRaw(fm, summary, cur.review, setlist), existing.slug);
  if (section.collection.serialize(merged) === before) return null;
  return takeImage ? { card: merged, image, removeImage: own || undefined } : { card: merged };
}

export interface ImportResult {
  commitSha: string | null;
  written: number;
}

export async function runImport(
  settings: Settings,
  items: ImportItem[],
  resolutions: Record<string, Resolution>,
): Promise<ImportResult> {
  const writes: (ImportWrite & { section: ExchangeSection })[] = [];
  for (const item of items) {
    const write = resolveItem(item, resolutions[item.id] ?? 'fill');
    if (write && item.section) writes.push({ ...write, section: item.section });
  }
  if (writes.length === 0) return { commitSha: null, written: 0 };

  // Если ветка ушла вперёд между чтением и записью, GitHub откажет, и импорт можно просто повторить
  const headSha = await getLatestCommitSha(settings);
  const files = await Promise.all(writes.map(async w => {
    const path = `${w.section.folder}/${w.card.slug}.md`;
    // Поля, которых приложение не знает, берём из файла как он есть сейчас, а не из кэша
    let original: string | undefined;
    try {
      original = (await getFile(settings, path, headSha)).content;
    } catch (e) {
      if (!(e instanceof GitHubError && e.type === 'not_found')) throw e;
    }
    return { path, content: cardContent(w.section.collection, w.card, original) };
  }));
  const imageFiles: CommitFile[] = [];
  for (const w of writes) {
    if (w.image) {
      const base64 = await blobToBase64(new Blob([w.image.data as BlobPart]));
      imageFiles.push({ path: imagePath(w.section.folder, w.card.slug, w.image.name), base64 });
    }
    if (w.removeImage) imageFiles.push({ path: imagePath(w.section.folder, w.card.slug, w.removeImage), remove: true });
  }
  const commitSha = await commitFiles(
    settings,
    headSha,
    [...files, ...imageFiles],
    `Import ${writes.length} card${writes.length === 1 ? '' : 's'}`,
  );

  // Карточки сразу видны в лентах; SHA кэша не двигаем — сверка с веткой дочитает и чужие изменения, если были.
  // Кэш, который ещё ни разу не загружался, не трогаем — его заполнит полная загрузка
  for (const w of writes) {
    if (await w.section.collection.cache.getCommitSha() !== null) await w.section.collection.cache.upsert(w.card);
    if (w.image) await cacheImage(imagePath(w.section.folder, w.card.slug, w.image.name), new Blob([w.image.data as BlobPart]));
  }
  return { commitSha, written: writes.length };
}
