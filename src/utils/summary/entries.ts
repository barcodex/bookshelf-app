import { BookFormData } from '../../types/book';
import { ConcertFormData } from '../../types/concert';
import { EventFormData } from '../../types/event';
import { MovieFormData } from '../../types/movie';
import { SeriesFormData } from '../../types/series';
import { ImageRef } from '../../types/summary';
import { SectionId } from '../sections';

// Одна запись дневника в общем для всех разделов виде — из таких считаются итоги
export interface Entry {
  section: SectionId;
  slug: string;
  date: string;        // YYYY-MM-DD (бывает и просто YYYY)
  title: string;
  creator: string;     // автор, режиссёр, артист, лектор; у сериала — название сериала
  place: string;       // площадка («Hallenstadion, Zürich») или где смотрели («Netflix»)
  city: string;        // город из «Площадка, Город»; '' если его нет
  rating: number;      // 0 — без оценки
  image?: ImageRef;
  media?: string;      // книги: аудио / бумажная / электронная
  language?: string;   // книги: язык оригинала
  pubYear?: number;    // год выхода
  kind?: string;       // концерты: standup; театр: musical, play…
  started?: string;    // книги: дата начала
}

export interface DiaryData {
  books: BookFormData[];
  films: MovieFormData[];
  series: SeriesFormData[];
  concerts: ConcertFormData[];
  theatre: EventFormData[];
  exhibitions: EventFormData[];
  lectures: EventFormData[];
}

const cityOf = (place: string) => {
  const parts = place.split(',').map(s => s.trim()).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : '';
};

const year = (s: string) => {
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const img = (folder: string, slug: string, name: string): ImageRef | undefined =>
  name ? { folder, slug, name } : undefined;

export function toEntries(data: DiaryData): Entry[] {
  const out: Entry[] = [];
  for (const b of data.books) {
    if (!b.date_finished || b.date_abandoned) continue;
    out.push({
      section: 'books', slug: b.slug, date: b.date_finished, title: b.title, creator: b.author,
      place: '', city: '', rating: b.rating, image: img('books', b.slug, b.cover),
      media: b.media, language: b.original_language, pubYear: year(b.year), started: b.date_started,
    });
  }
  for (const m of data.films) {
    if (!m.date_watched || m.abandoned) continue;
    out.push({
      section: 'films', slug: m.slug, date: m.date_watched, title: m.title, creator: m.director,
      place: m.where_watched, city: cityOf(m.where_watched), rating: m.rating,
      image: img('movies', m.slug, m.poster), pubYear: year(m.year),
    });
  }
  for (const s of data.series) {
    if (!s.date_finished || s.abandoned) continue;
    out.push({
      section: 'series', slug: s.slug, date: s.date_finished, title: `${s.title} · S${s.season}`, creator: s.title,
      place: s.where_watched, city: '', rating: s.rating,
      image: img('series', s.slug, s.poster), pubYear: year(s.year),
    });
  }
  for (const c of data.concerts) {
    if (!c.date_attended) continue;
    out.push({
      section: 'concerts', slug: c.slug, date: c.date_attended, title: c.artist, creator: c.artist,
      place: c.venue, city: cityOf(c.venue), rating: c.rating,
      image: img('concerts', c.slug, c.poster), kind: c.kind,
    });
  }
  const events: [SectionId, string, EventFormData[]][] = [
    ['theatre', 'theatre', data.theatre],
    ['exhibitions', 'exhibitions', data.exhibitions],
    ['lectures', 'lectures', data.lectures],
  ];
  for (const [section, folder, items] of events) {
    for (const e of items) {
      if (!e.date_attended) continue;
      out.push({
        section, slug: e.slug, date: e.date_attended, title: e.title, creator: e.author,
        place: e.venue, city: cityOf(e.venue), rating: e.rating,
        image: img(folder, e.slug, e.poster), kind: e.kind,
      });
    }
  }
  return out;
}
