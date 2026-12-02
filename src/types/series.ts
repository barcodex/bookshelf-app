// Карточка сериала: одна запись на один сезон
export interface SeriesFormData {
  slug: string;           // имя файла без .md — не хранится во фронтматтере
  title: string;
  original_title: string; // только если отличается от title
  season: string;         // номер сезона; у мини-сериала 1
  creator: string;        // автор или шоураннер, необязательно
  year: string;           // год выхода сезона
  imdb: string;           // ссылка на сериал в IMDb или ''
  tags: string[];
  rating: number;         // 0 = не задан, 1–10 (дробная — с лестницы рейтинга)
  abandoned: boolean;     // «не досмотрено» — сезон брошен на середине
  date_started: string;   // когда начали смотреть сезон, необязательно
  date_finished: string;  // когда досмотрели (или бросили) сезон, обязательно
  where_watched: string;  // Netflix, Apple TV…
  poster: string;         // имя файла постера в series/images/<slug>/ или ''
  summary: string;
  review: string;
}

export const emptySeries: SeriesFormData = {
  slug: '',
  title: '',
  original_title: '',
  season: '1',
  creator: '',
  year: '',
  imdb: '',
  tags: [],
  rating: 0,
  abandoned: false,
  date_started: '',
  date_finished: '',
  where_watched: '',
  poster: '',
  summary: '',
  review: '',
};
