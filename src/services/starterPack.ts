// Стартовый набор: популярные книги, фильмы и мини-сериалы, которые новый пользователь может сразу
// отметить как прочитанные или просмотренные. Наборы лежат в открытом репозитории bookshelf-companion
// в формате обмена карточками (docs/export-format.md); картинки берутся по прямым ссылкам.
import { ImportedCard, exchangeSections, loadSection, parseExportFile, planImport, runImport } from './exchange';
import { imagesSupported } from './images';
import { Settings } from './storage';

export const STARTER_BASE = 'https://cdn.jsdelivr.net/gh/barcodex/bookshelf-companion@main';

// Языки, для которых набор уже есть; для остальных экран не показывается
const PACK_LANGUAGES = ['ru'];

export function starterPackLanguage(language: string): string | null {
  return PACK_LANGUAGES.includes(language) ? language : null;
}

export interface StarterCard {
  id: string;
  card: ImportedCard;
  imageUrl: string | null;
}

export async function loadStarterPack(lang: string): Promise<StarterCard[]> {
  const res = await fetch(`${STARTER_BASE}/${lang}/cards.json`);
  if (!res.ok) throw new Error(`starter pack ${res.status}`);
  const text = await res.text();
  const raw = JSON.parse(text) as { cards?: { section?: string; slug?: string; image?: string }[] };
  // Путь картинки отсчитывается от папки языка; parseExportFile его не берёт, потому что архива нет
  const images = new Map<string, string>();
  for (const c of raw.cards ?? []) {
    if (typeof c.image === 'string' && /^images\/[\w/.-]+$/.test(c.image)) images.set(`${c.section}/${c.slug}`, c.image);
  }
  return parseExportFile(text).map((card, i) => {
    const image = images.get(`${card.section}/${card.slug}`);
    return { id: String(i), card, imageUrl: image ? `${STARTER_BASE}/${lang}/${image}` : null };
  });
}

// Пишет выбранные карточки одним коммитом через импорт. Совпавшие со своими карточки дополняются
// (пустые поля и Резюме), свои даты, оценки и отзывы не трогаются.
export async function addStarterCards(settings: Settings, chosen: StarterCard[]): Promise<number> {
  const cards = await Promise.all(chosen.map(async ({ card, imageUrl }) => {
    if (!imageUrl || !imagesSupported) return card;
    try {
      const res = await fetch(imageUrl);
      if (!res.ok) return card;
      return { ...card, image: imageUrl.split('/').pop()!, imageData: new Uint8Array(await res.arrayBuffer()) };
    } catch {
      return card; // без картинки карточка всё равно нужна
    }
  }));
  const folders = new Set(cards.map(c => c.section));
  const existing = new Map<string, { slug: string }[]>();
  for (const section of exchangeSections.filter(s => folders.has(s.folder))) {
    existing.set(section.folder, await loadSection(section, settings));
  }
  const items = planImport(cards, existing);
  const result = await runImport(settings, items, Object.fromEntries(items.map(i => [i.id, 'fill' as const])));
  return result.written;
}
